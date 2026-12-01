/**
 * Tela "Relatório": relatório individual completo do aluno, com estatísticas e gráficos.
 * Somente leitura: não altera dados cadastrados.
 */
var RelatorioView = (function () {
  var selecao = { turmaId: '', alunoId: '' };
  var COR = { prim: '#4f46e5', verde: '#10b981', amarelo: '#f59e0b', vermelho: '#ef4444', roxo: '#8b5cf6', azul: '#3b82f6', grid: '#e2e8f0', texto: '#64748b' };
  var FAIXAS = ['0-2,9', '3-4,9', '5-6,9', '7-8,9', '9-10'];
  var CORES_FAIXA = ['#ef4444', '#f97316', '#f59e0b', '#10b981', '#059669'];

  function render(container) {
    var turmas = Estado.turmas || [];
    if (!selecao.turmaId && turmas.length) selecao.turmaId = turmas[0].id;
    container.innerHTML = montar(turmas);
    ligar(container);
    if (selecao.turmaId) carregarAlunos(container, selecao.turmaId, true);
  }

  function montar(turmas) {
    return (
      '<div class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Relatório</h1>' +
          '<p class="page-subtitle">Selecione um aluno para gerar um relatório individual completo do ano, com estatísticas, gráficos e PDF.</p>' +
        '</div>' +
        '<div class="page-actions no-print">' +
          '<button type="button" class="btn btn-primary" data-pdf-relatorio disabled>' +
            Ui.icone('download') + 'Exportar PDF' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-body tight">' +
          '<div class="toolbar">' +
            campoTurma(turmas) +
            '<div class="field" style="min-width:260px; flex:1 1 320px">' +
              '<label class="label" for="rel-aluno">Aluno</label>' +
              '<select class="select" id="rel-aluno" disabled><option value="">Selecione uma turma primeiro</option></select>' +
            '</div>' +
            '<div class="spacer"></div>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-atualizar-rel">' +
              Ui.icone('refresh') + 'Atualizar' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="rel-conteudo">' +
        Ui.vazio({ icone: 'sheet', titulo: 'Selecione um aluno', texto: 'O relatório anual completo do aluno será exibido aqui com estatísticas, gráficos e opção de exportar em PDF.' }) +
      '</div>'
    );
  }

  function campoTurma(turmas) {
    var opcoes = turmas.map(function (turma) {
      return '<option value="' + Ui.escaparHtml(turma.id) + '"' + (turma.id === selecao.turmaId ? ' selected' : '') + '>' +
        Ui.escaparHtml(turma.nome) + ' — ' + turma.ano + '</option>';
    }).join('');
    return (
      '<div class="field" style="min-width:240px; flex:1 1 280px">' +
        '<label class="label" for="rel-turma">Turma</label>' +
        '<select class="select" id="rel-turma"' + (turmas.length ? '' : ' disabled') + '>' +
          (opcoes || '<option value="">Nenhuma turma cadastrada</option>') +
        '</select>' +
      '</div>'
    );
  }

  function ligar(container) {
    var turmaSel = container.querySelector('#rel-turma');
    var alunoSel = container.querySelector('#rel-aluno');
    var btnAtualizar = container.querySelector('[data-atualizar-rel]');
    var btnPdf = container.querySelector('[data-pdf-relatorio]');
    if (turmaSel) turmaSel.addEventListener('change', function () { selecao.turmaId = turmaSel.value; selecao.alunoId = ''; carregarAlunos(container, selecao.turmaId, true); });
    if (alunoSel) alunoSel.addEventListener('change', function () { selecao.alunoId = alunoSel.value; carregarRelatorio(container); });
    if (btnAtualizar) btnAtualizar.addEventListener('click', function () { carregarAlunos(container, selecao.turmaId, true); });
    if (btnPdf) btnPdf.addEventListener('click', function () { exportarPdf(container); });
  }

  async function carregarAlunos(container, turmaId, recarregar) {
    var alunoSel = container.querySelector('#rel-aluno');
    var btnPdf = container.querySelector('[data-pdf-relatorio]');
    var conteudo = container.querySelector('#rel-conteudo');
    if (!turmaId) {
      if (alunoSel) { alunoSel.disabled = true; alunoSel.innerHTML = '<option value="">Nenhuma turma cadastrada</option>'; }
      if (btnPdf) btnPdf.disabled = true;
      return;
    }
    if (alunoSel) { alunoSel.disabled = true; alunoSel.innerHTML = '<option value="">Carregando alunos...</option>'; }
    try {
      var alunos = await Api.listarAlunos(turmaId);
      if (!naTela(container)) return;
      alunos = (alunos || []).slice().sort(function (a, b) { return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' }); });
      if (alunoSel) {
        alunoSel.disabled = false;
        alunoSel.innerHTML = '<option value="">Selecione um aluno</option>' + alunos.map(function (aluno) {
          return '<option value="' + Ui.escaparHtml(aluno.id) + '"' + (aluno.id === selecao.alunoId ? ' selected' : '') + '>' + Ui.escaparHtml(aluno.nome) + '</option>';
        }).join('');
        if (selecao.alunoId && !alunos.some(function (a) { return a.id === selecao.alunoId; })) selecao.alunoId = '';
      }
      if (!alunos.length) {
        if (conteudo) conteudo.innerHTML = Ui.vazio({ icone: 'users', titulo: 'Nenhum aluno nesta turma', texto: 'Cadastre alunos na turma para gerar relatório.' });
        if (btnPdf) btnPdf.disabled = true;
        return;
      }
      if (recarregar) carregarRelatorio(container);
    } catch (erro) {
      if (!naTela(container)) return;
      if (conteudo) conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar os alunos.'), 'erro');
    }
  }

  async function carregarRelatorio(container) {
    var conteudo = container.querySelector('#rel-conteudo');
    var btnPdf = container.querySelector('[data-pdf-relatorio]');
    if (!selecao.turmaId || !selecao.alunoId) {
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) conteudo.innerHTML = Ui.vazio({ icone: 'sheet', titulo: 'Selecione um aluno', texto: 'O relatório anual completo do aluno será exibido aqui com estatísticas, gráficos e opção de exportar em PDF.' });
      return;
    }
    if (conteudo) conteudo.innerHTML = Ui.carregando('Carregando relatório...');
    try {
      var dados = await obterDados(selecao.turmaId, selecao.alunoId);
      if (!naTela(container)) return;
      container._relDados = dados;
      if (conteudo) conteudo.innerHTML = renderRelatorio(dados);
      if (btnPdf) btnPdf.disabled = false;
    } catch (erro) {
      if (!naTela(container)) return;
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar o relatório.'), 'erro');
    }
  }

  async function obterDados(turmaId, alunoId) {
    var turma = await Api.obterTurma(turmaId);
    var resumo = await Api.obterResumo(turmaId);
    var alunoResumo = null;
    (resumo.alunos || []).forEach(function (a) { if (a.id === alunoId) alunoResumo = a; });
    if (!alunoResumo) throw new Error('Aluno não encontrado.');
    var materias = (resumo.materias || []);
    var tarefas = [];
    materias.forEach(function (materia) {
      [1, 2, 3, 4].forEach(function (bim) {
        tarefas.push(Api.obterGrade(turmaId, materia.id, bim).then(function (grade) { return { materia: materia, bimestre: bim, grade: grade }; }).catch(function () { return { materia: materia, bimestre: bim, grade: null }; }));
      });
      tarefas.push(Api.obterBoletim(turmaId, materia.id).then(function (boletim) { return { materia: materia, bimestre: 0, boletim: boletim }; }).catch(function () { return { materia: materia, bimestre: 0, boletim: null }; }));
    });
    var resultados = await Promise.all(tarefas);
    var grades = {}, situacoes = {};
    resultados.forEach(function (r) {
      var mid = r.materia.id;
      if (r.bimestre > 0) { if (!grades[mid]) grades[mid] = {}; grades[mid][r.bimestre] = r.grade; }
      else if (r.boletim && r.boletim.alunos) { r.boletim.alunos.forEach(function (a) { if (a.id === alunoId) situacoes[mid] = a.situacao || ''; }); }
    });
    var dados = { turma: turma, resumo: resumo, aluno: alunoResumo, materias: materias, grades: grades, situacoes: situacoes };
    dados.stats = calcularStats(dados);
    return dados;
  }

  /* ---------- Estatísticas ---------- */
  function numeros(arr) { return (arr || []).filter(function (v) { return v !== null && v !== undefined && v !== '' && isFinite(Number(v)); }).map(Number); }
  function media(arr) { var v = numeros(arr); if (!v.length) return null; var s = 0; v.forEach(function (n) { s += n; }); return s / v.length; }
  function mediana(arr) { var v = numeros(arr).slice().sort(function(a,b){return a-b;}); if (!v.length) return null; var m = Math.floor(v.length/2); return v.length%2 ? v[m] : (v[m-1]+v[m])/2; }
  function desvio(arr) { var v = numeros(arr); if (v.length < 2) return 0; var m = media(v), s = 0; v.forEach(function(n){ s += Math.pow(n-m,2); }); return Math.sqrt(s/(v.length-1)); }
  function percentil(arr, p) { var v = numeros(arr).slice().sort(function(a,b){return a-b;}); if (!v.length) return null; var i = (p/100)*(v.length-1), b = Math.floor(i), r = i-b; return b+1>=v.length ? v[b] : v[b]+r*(v[b+1]-v[b]); }
  function distribuicao(arr) { var d = {}; FAIXAS.forEach(function(f){d[f]=0;}); numeros(arr).forEach(function(v){ if(v<3)d['0-2,9']++; else if(v<5)d['3-4,9']++; else if(v<7)d['5-6,9']++; else if(v<9)d['7-8,9']++; else d['9-10']++; }); return d; }

  function calcularStats(dados) {
    var aluno = dados.aluno, materias = dados.materias;
    var notasIndividuais = [], avalTotal = 0, avalLancadas = 0, materiasStats = [];
    var evolucaoBim = [1,2,3,4].map(function(b){ return { bimestre:b, valores:[] }; });
    materias.forEach(function (materia) {
      var m = aluno.materias[materia.id] || {}, bims = m.bimestres || {}, notasMat = [];
      [1,2,3,4].forEach(function (b) {
        var grade = dados.grades[materia.id] ? dados.grades[materia.id][b] : null;
        var avs = grade && grade.avaliacoes ? grade.avaliacoes : [];
        var notas = grade && grade.notas ? grade.notas : {};
        avs.forEach(function (av) {
          avalTotal++;
          var chave = aluno.id + ':' + av.id;
          if (Object.prototype.hasOwnProperty.call(notas, chave) && notas[chave] !== null && notas[chave] !== undefined && notas[chave] !== '') {
            var nv = Number(notas[chave]);
            if (isFinite(nv)) { avalLancadas++; notasIndividuais.push(nv); notasMat.push(nv); }
          }
        });
        var mb = valorBimestre(bims[b]);
        if (mb !== null && mb !== undefined && isFinite(Number(mb))) evolucaoBim[b-1].valores.push(Number(mb));
      });
      var mf = m.mediaFinalExata !== null && m.mediaFinalExata !== undefined ? Number(m.mediaFinalExata) : (m.mediaFinal !== null && m.mediaFinal !== undefined && m.mediaFinal !== '' ? Number(m.mediaFinal) : null);
      materiasStats.push({ id: materia.id, nome: materia.nome, mediaFinal: isFinite(mf) ? mf : null, situacao: dados.situacoes[materia.id] || '', bimestres: [1,2,3,4].map(function(b){ return valorBimestre((bims||{})[b]); }), mediaNotas: media(notasMat), qtdNotas: numeros(notasMat).length });
    });
    var mediasFinais = materiasStats.map(function(m){ return m.mediaFinal; });
    var sit = { aprovado:0, reprovado:0, conselho_aprov:0, conselho_repr:0, freq:0, nota:0, indefinido:0 };
    materiasStats.forEach(function(m){ var s = m.situacao; if (s === 'aprovado') sit.aprovado++; else if (s === 'reprovado') sit.reprovado++; else if (s === 'aprovado_conselho') sit.conselho_aprov++; else if (s === 'reprovado_conselho') sit.conselho_repr++; else if (s === 'reprovado_frequencia') sit.freq++; else if (s === 'reprovado_nota') sit.nota++; else sit.indefinido++; });
    var evolucao = evolucaoBim.map(function(e){ return { bimestre: e.bimestre, media: media(e.valores) }; });
    var melhor = null, pior = null;
    materiasStats.forEach(function(m){ if (m.mediaFinal === null || !isFinite(m.mediaFinal)) return; if (!melhor || m.mediaFinal > melhor.mediaFinal) melhor = m; if (!pior || m.mediaFinal < pior.mediaFinal) pior = m; });
    var rec1 = 0, rec2 = 0;
    materiasStats.forEach(function(m){ var b=m.bimestres; var s1=(b[0]!=null&&b[1]!=null)?(Number(b[0])+Number(b[1]))/2:null; var s2=(b[2]!=null&&b[3]!=null)?(Number(b[2])+Number(b[3]))/2:null; if(s1!==null&&s1<5)rec1++; if(s2!==null&&s2<5)rec2++; });
    var baseDist = notasIndividuais.length ? notasIndividuais : mediasFinais;
    return {
      geral: { media: media(mediasFinais), mediana: mediana(mediasFinais), dp: desvio(mediasFinais), min: (function(){var v=numeros(mediasFinais); return v.length?Math.min.apply(null,v):null;})(), max: (function(){var v=numeros(mediasFinais); return v.length?Math.max.apply(null,v):null;})(), q1: percentil(mediasFinais,25), q3: percentil(mediasFinais,75) },
      notas: { total: avalTotal, lancadas: avalLancadas, pendentes: Math.max(0, avalTotal-avalLancadas), media: media(notasIndividuais), mediana: mediana(notasIndividuais), dp: desvio(notasIndividuais), min: (function(){var v=numeros(notasIndividuais); return v.length?Math.min.apply(null,v):null;})(), max: (function(){var v=numeros(notasIndividuais); return v.length?Math.max.apply(null,v):null;})() },
      distribuicao: distribuicao(baseDist), distribuicaoBase: notasIndividuais.length ? 'notas individuais' : 'médias finais',
      evolucao: evolucao, materias: materiasStats, situacoes: sit, melhor: melhor, pior: pior,
      recuperacao: { semestre1: rec1, semestre2: rec2 },
      acimaMedia: numeros(mediasFinais).filter(function(v){return v>=7;}).length,
      abaixo5: numeros(mediasFinais).filter(function(v){return v<5;}).length
    };
  }

  /* ---------- Render ---------- */
  function renderRelatorio(dados) {
    var a = dados.aluno, t = dados.turma, st = dados.stats;
    return (
      '<div class=\"card\" style=\"margin-bottom:16px\">' +
        '<div class=\"card-header\"><div>' +
          '<div class=\"card-title\">Relatório anual — ' + Ui.escaparHtml(a.nome) + '</div>' +
          '<div class=\"card-subtitle\">' + Ui.escaparHtml(t.nome) + ' · Ano ' + Ui.escaparHtml(String(t.ano)) + ' · Emitido em ' + new Date().toLocaleDateString('pt-BR') + '</div>' +
        '</div><div class=\"row\">' + Ui.badge('Média geral: ' + Ui.formatarNota(a.mediaGeral), 'badge-primary') + '</div></div>' +
      '</div>' +
      renderKpis(st) +
      renderGraficos(st) +
      renderResumoEstatistico(st) +
      renderMaterias(dados)
    );
  }

  function kpi(label, valor, sub, cls) {
    return '<div class=\"kpi-card ' + (cls||'') + '\"><div class=\"kpi-top\"><span class=\"kpi-label\">' + Ui.escaparHtml(label) + '</span></div>' +
      '<div class=\"kpi-value\">' + valor + '</div>' + (sub ? '<div class=\"kpi-sub\">' + Ui.escaparHtml(sub) + '</div>' : '') + '</div>';
  }

  function renderKpis(st) {
    var sitTotal = st.situacoes.aprovado + st.situacoes.reprovado + st.situacoes.conselho_aprov + st.situacoes.conselho_repr + st.situacoes.freq + st.situacoes.nota;
    return '<div class=\"kpi-grid\" style=\"margin-bottom:16px\">' +
      kpi('Média geral', Ui.formatarNota(st.geral.media), st.materias.length + ' matérias', 'kpi-info') +
      kpi('Mediana', Ui.formatarNota(st.geral.mediana), 'médias finais', '') +
      kpi('Melhor matéria', st.melhor ? Ui.formatarNota(st.melhor.mediaFinal) : '—', st.melhor ? st.melhor.nome : 'Sem dados', 'kpi-success') +
      kpi('Pior matéria', st.pior ? Ui.formatarNota(st.pior.mediaFinal) : '—', st.pior ? st.pior.nome : 'Sem dados', 'kpi-warning') +
      kpi('Avaliações lançadas', String(st.notas.lancadas) + '/' + String(st.notas.total), st.notas.pendentes + ' pendente(s)', '') +
      kpi('Aprovações', String(st.situacoes.aprovado + st.situacoes.conselho_aprov), 'de ' + sitTotal + ' com situação', 'kpi-success') +
      '</div>';
  }

  function renderGraficos(st) {
    var evol = st.evolucao.map(function(e){ return e.media; });
    var matItens = st.materias.filter(function(m){ return m.mediaFinal !== null; }).map(function(m){ return { nome: m.nome, valor: m.mediaFinal, cor: m.mediaFinal < 5 ? COR.vermelho : (m.mediaFinal < 7 ? COR.amarelo : COR.verde) }; });
    return (
      '<div class=\"chart-grid chart-grid--2\" style=\"margin-bottom:16px\">' +
        chartCard('Evolução por bimestre', 'Média do aluno em cada bimestre', '<div class=\"chart-wrap\">' + svgLinha(['1º bim','2º bim','3º bim','4º bim'], [{ valores: evol, cor: COR.prim }], { corte: 5 }) + '</div>') +
        chartCard('Médias por matéria', 'Média final em cada disciplina', '<div class=\"chart-wrap\">' + svgBarras(matItens.length ? matItens : [{nome:'Sem dados',valor:0,cor:COR.grid}]) + '</div>') +
        chartCard('Distribuição de notas', 'Base: ' + st.distribuicaoBase, '<div class=\"chart-wrap\">' + svgHistograma(st.distribuicao) + '</div>') +
        chartCard('Situação por matéria', 'Situações registradas nas disciplinas', '<div class=\"chart-wrap\">' + svgDonut(fatiasSituacao(st.situacoes), { centro: 'matérias' }) + '</div>', legenda(fatiasSituacao(st.situacoes))) +
      '</div>'
    );
  }

  function chartCard(titulo, sub, corpo, legendaHtml) {
    return '<div class=\"chart-card\"><div class=\"chart-card-head\"><div class=\"chart-card-title\">' + Ui.escaparHtml(titulo) + '</div>' +
      (sub ? '<div class=\"chart-card-sub\">' + Ui.escaparHtml(sub) + '</div>' : '') + '</div><div class=\"chart-card-body\">' + corpo + '</div>' +
      (legendaHtml ? '<div class=\"chart-legend\">' + legendaHtml + '</div>' : '') + '</div>';
  }
  function legenda(itens) { return itens.map(function(i){ return '<span class=\"legend-item\"><span class=\"legend-swatch\" style=\"background:' + i.cor + '\"></span>' + Ui.escaparHtml(i.nome) + ' <span class=\"legend-value\">' + (i.valor||0) + '</span></span>'; }).join(''); }
  function fatiasSituacao(s) {
    return [
      { nome:'Aprovado', valor:s.aprovado, cor:COR.verde }, { nome:'Aprov. conselho', valor:s.conselho_aprov, cor:'#34d399' },
      { nome:'Reprovado', valor:s.reprovado, cor:COR.vermelho }, { nome:'Repr. conselho', valor:s.conselho_repr, cor:'#f87171' },
      { nome:'Repr. frequência', valor:s.freq, cor:COR.amarelo }, { nome:'Repr. nota', valor:s.nota, cor:COR.roxo },
      { nome:'Sem situação', valor:s.indefinido, cor:'#94a3b8' }
    ].filter(function(i){ return i.valor > 0; });
  }

  function renderResumoEstatistico(st) {
    var g = st.geral, n = st.notas;
    function row(label, val) { return '<tr><td>' + Ui.escaparHtml(label) + '</td><td class=\"center\"><strong>' + (val === null || val === undefined ? '—' : Ui.formatarNota(val)) + '</strong></td></tr>'; }
    return (
      '<div class=\"card\" style=\"margin-bottom:16px\"><div class=\"card-header\"><div><div class=\"card-title\">Estatísticas do aluno</div><div class=\"card-subtitle\">Resumo descritivo calculado a partir dos dados cadastrados (somente leitura)</div></div></div>' +
      '<div class=\"card-body\"><div class=\"grid\" style=\"display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px\">' +
        '<div><div class=\"muted small\" style=\"margin-bottom:8px;font-weight:700\">Médias finais por matéria</div><div class=\"table-wrap\"><table class=\"table\"><tbody>' +
          row('Média', g.media) + row('Mediana', g.mediana) + row('Desvio padrão', g.dp) + row('Mínima', g.min) + row('Máxima', g.max) + row('1º quartil (Q1)', g.q1) + row('3º quartil (Q3)', g.q3) +
          '<tr><td>Matérias >= 7,0</td><td class=\"center\"><strong>' + st.acimaMedia + '</strong></td></tr>' +
          '<tr><td>Matérias < 5,0</td><td class=\"center\"><strong>' + st.abaixo5 + '</strong></td></tr>' +
          '<tr><td>Rec. 1º semestre (matérias)</td><td class=\"center\"><strong>' + st.recuperacao.semestre1 + '</strong></td></tr>' +
          '<tr><td>Rec. 2º semestre (matérias)</td><td class=\"center\"><strong>' + st.recuperacao.semestre2 + '</strong></td></tr>' +
        '</tbody></table></div></div>' +
        '<div><div class=\"muted small\" style=\"margin-bottom:8px;font-weight:700\">Notas individuais de avaliações</div><div class=\"table-wrap\"><table class=\"table\"><tbody>' +
          '<tr><td>Avaliações</td><td class=\"center\"><strong>' + n.lancadas + ' / ' + n.total + '</strong></td></tr>' +
          row('Média das notas', n.media) + row('Mediana das notas', n.mediana) + row('Desvio padrão', n.dp) + row('Menor nota', n.min) + row('Maior nota', n.max) +
        '</tbody></table></div></div>' +
      '</div></div></div>'
    );
  }

  function renderMaterias(dados) {
    var cards = dados.materias.map(function (m) { return cardMateria(dados, m); }).join('');
    return '<div class=\"card\" style=\"margin-bottom:16px\"><div class=\"card-header\"><div><div class=\"card-title\">Detalhamento por matéria</div><div class=\"card-subtitle\">Notas, médias, avaliações e situação durante o ano letivo</div></div></div></div>' +
      (cards || Ui.vazio({ icone:'book', titulo:'Sem matérias', texto:'A turma não possui matérias cadastradas.' }));
  }

  function cardMateria(dados, materia) {
    var m = dados.aluno.materias[materia.id] || {}, sit = dados.situacoes[materia.id] || '', bims = m.bimestres || {};
    var blocos = [1,2,3,4].map(function(b){ var grade = dados.grades[materia.id] ? dados.grades[materia.id][b] : null; return blocoBimestre(grade, dados.aluno.id, b, bims[b]); }).join('');
    return '<div class=\"card\" style=\"margin-bottom:16px\"><div class=\"card-header\"><div><div class=\"card-title\">' + Ui.escaparHtml(materia.nome) + '</div>' +
      '<div class=\"card-subtitle\">Média final: ' + Ui.formatarNota(m.mediaFinal) + ' · Situação: ' + Ui.escaparHtml(rotuloSituacao(sit)) + '</div></div></div>' +
      '<div class=\"card-body\">' + blocos + '</div></div>';
  }

  function blocoBimestre(grade, alunoId, bimestre, calcBim) {
    var avaliacoes = grade && grade.avaliacoes ? grade.avaliacoes : [];
    var notas = grade && grade.notas ? grade.notas : {};
    var mediaB = calcBim ? valorBimestre(calcBim) : null;
    var linhas = avaliacoes.map(function (av) {
      var chave = alunoId + ':' + av.id;
      var v = Object.prototype.hasOwnProperty.call(notas, chave) ? notas[chave] : null;
      return '<tr><td>' + Ui.escaparHtml(av.nome) + '</td><td class=\"center\">' + formatarPercentual(av.peso) + '</td><td class=\"center\">' + (v==null||v===''?'—':Ui.formatarNota(v)) + '</td></tr>';
    }).join('');
    return '<div style=\"margin-bottom:16px\"><div class=\"row\" style=\"justify-content:space-between;margin-bottom:8px;gap:8px;flex-wrap:wrap\"><strong>' + bimestre + 'º bimestre</strong><span class=\"muted small\">Média: ' + (mediaB==null?'—':Ui.formatarNota(mediaB)) + '</span></div>' +
      (avaliacoes.length ? '<div class=\"table-wrap\"><table class=\"table\"><thead><tr><th>Avaliação</th><th class=\"center\">Peso</th><th class=\"center\">Nota</th></tr></thead><tbody>' + linhas + '</tbody></table></div>' : '<div class=\"muted small\">Nenhuma avaliação cadastrada neste bimestre.</div>') + '</div>';
  }

  /* ---------- SVG charts (UI) ---------- */
  function corTextoSvg() { return document.documentElement.getAttribute('data-tema') === 'escuro' ? '#e2e8f0' : COR.texto; }
  function corValorSvg() { return document.documentElement.getAttribute('data-tema') === 'escuro' ? '#e2e8f0' : '#334155'; }
  function corCentroSvg() { return document.documentElement.getAttribute('data-tema') === 'escuro' ? '#f8fafc' : '#0f172a'; }
  function ponto(v, min, max, top, h) { var n = (v===null||v===undefined||!isFinite(Number(v))) ? min : Math.min(Math.max(Number(v),min),max); return top + h - ((n-min)/(max-min))*h; }
  function svgLinha(labels, series, opcoes) {
    opcoes = opcoes || {}; var W=460,H=195,m={t:12,r:12,b:28,l:30},w=W-m.l-m.r,h=H-m.t-m.b,min=0,max=10,g=[];
    g.push('<svg viewBox=\"0 0 '+W+' '+H+'\" preserveAspectRatio=\"xMidYMid meet\">');
    
    for (var i=0;i<=5;i++){ var y=m.t+h-(i/5)*h; g.push('<line x1=\"'+m.l+'\" y1=\"'+y+'\" x2=\"'+(W-m.r)+'\" y2=\"'+y+'\" stroke="var(--chart-grid)"/>'); g.push('<text x=\"'+(m.l-7)+'\" y=\"'+(y+3.5)+'\" text-anchor=\"end\" font-size=\"10\" fill="var(--chart-text)">'+(i*2)+'</text>'); }
    if (opcoes.corte!=null){ var yc=ponto(opcoes.corte,min,max,m.t,h); g.push('<line x1=\"'+m.l+'\" y1=\"'+yc+'\" x2=\"'+(W-m.r)+'\" y2=\"'+yc+'\" stroke=\"'+COR.vermelho+'\" stroke-dasharray=\"5 4\" opacity=\"0.65\"/>'); }
    series.forEach(function(s){ var pts=(s.valores||[]).map(function(v,i){ var x=labels.length===1?m.l+w/2:m.l+(i/(labels.length-1))*w; return {x:x,y:(v===null||v===undefined||!isFinite(Number(v)))?null:ponto(v,min,max,m.t,h),v:v}; });
      var path=pts.filter(function(p){return p.y!==null;}).map(function(p,i){return (i?'L':'M')+p.x.toFixed(1)+' '+p.y.toFixed(1);}).join(' ');
      if(path) g.push('<path d=\"'+path+'\" fill=\"none\" stroke=\"'+s.cor+'\" stroke-width=\"2.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/>');
      pts.forEach(function(p){ if(p.y!==null){ g.push('<circle cx=\"'+p.x.toFixed(1)+'\" cy=\"'+p.y.toFixed(1)+'\" r=\"3.5\" fill=\"#fff\" stroke=\"'+s.cor+'\" stroke-width=\"2\"/>'); g.push('<text x=\"'+p.x.toFixed(1)+'\" y=\"'+(p.y-8).toFixed(1)+'\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill=\"'+s.cor+'\">'+Ui.formatarNota(p.v)+'</text>'); }});
    });
    labels.forEach(function(l,i){ var x=labels.length===1?m.l+w/2:m.l+(i/(labels.length-1))*w; g.push('<text x=\"'+x.toFixed(1)+'\" y=\"'+(H-8)+'\" text-anchor=\"middle\" font-size=\"10\" fill="var(--chart-text)">'+Ui.escaparHtml(l)+'</text>'); });
    g.push('</svg>'); return g.join('');
  }
  function svgBarras(itens) {
    var W=460, lh=31, H=Math.max(70,itens.length*lh+30), labelW=118, m={t:8,r:46,b:16,l:labelW}, w=W-m.l-m.r, max=10, g=[];
    g.push('<svg viewBox=\"0 0 '+W+' '+H+'\" preserveAspectRatio=\"xMidYMid meet\">');
    for(var i=0;i<=5;i++){ var x=m.l+(i/5)*w; g.push('<line x1=\"'+x.toFixed(1)+'\" y1=\"'+m.t+'\" x2=\"'+x.toFixed(1)+'\" y2=\"'+(H-m.b)+'\" stroke="var(--chart-grid)" stroke-width=\"0.8\"/>'); g.push('<text x=\"'+x.toFixed(1)+'\" y=\"'+(H-3)+'\" text-anchor=\"middle\" font-size=\"9\" fill=\"'+COR.texto+'\">'+(i*2)+'</text>'); }
    var xc=m.l+(5/max)*w; g.push('<line x1=\"'+xc.toFixed(1)+'\" y1=\"'+m.t+'\" x2=\"'+xc.toFixed(1)+'\" y2=\"'+(H-m.b)+'\" stroke=\"'+COR.vermelho+'\" stroke-dasharray=\"5 4\" opacity=\"0.6\"/>');
    itens.forEach(function(item,i){ var y=m.t+i*lh, v=(item.valor===null||item.valor===undefined||!isFinite(Number(item.valor)))?null:Number(item.valor), bw=v===null?0:(Math.min(Math.max(v,0),max)/max)*w, nome=String(item.nome||''), curto=nome.length>17?nome.slice(0,16)+'…':nome;
      g.push('<text x=\"'+(m.l-8)+'\" y=\"'+(y+17)+'\" text-anchor=\"end\" font-size=\"10.5\" fill=\"'+COR.texto+'\">'+Ui.escaparHtml(curto)+'</text>');
      g.push('<rect x=\"'+m.l+'\" y=\"'+(y+5)+'\" width=\"'+w.toFixed(1)+'\" height=\"15\" rx=\"7.5\" fill=\"#f1f5f9\"/>');
      if(bw>0) g.push('<rect x=\"'+m.l+'\" y=\"'+(y+5)+'\" width=\"'+bw.toFixed(1)+'\" height=\"15\" rx=\"7.5\" fill=\"'+(item.cor||COR.prim)+'\"/>');
      g.push('<text x=\"'+(m.l+w+7)+'\" y=\"'+(y+17)+'\" font-size=\"10.5\" font-weight=\"700\" fill=\"#334155\">'+(v===null?'—':Ui.formatarNota(v))+'</text>');
    });
    g.push('</svg>'); return g.join('');
  }
  function svgHistograma(dist) {
    var W=460,H=190,m={t:10,r:10,b:28,l:28},w=W-m.l-m.r,h=H-m.t-m.b,max=Math.max(1,Math.max.apply(null,FAIXAS.map(function(f){return dist[f]||0;}))),bw=w/FAIXAS.length-10,g=[];
    g.push('<svg viewBox=\"0 0 '+W+' '+H+'\" preserveAspectRatio=\"xMidYMid meet\">');
    
    for(var i=0;i<=4;i++){ var y=m.t+h-(i/4)*h; g.push('<line x1=\"'+m.l+'\" y1=\"'+y+'\" x2=\"'+(W-m.r)+'\" y2=\"'+y+'\" stroke="var(--chart-grid)"/>'); g.push('<text x=\"'+(m.l-6)+'\" y=\"'+(y+3)+'\" text-anchor=\"end\" font-size=\"9\" fill="var(--chart-text)">'+Math.round(max*i/4)+'</text>'); }
    FAIXAS.forEach(function(f,i){ var v=dist[f]||0, bh=(v/max)*h, x=m.l+i*(w/FAIXAS.length)+5, y=m.t+h-bh; g.push('<rect x=\"'+x.toFixed(1)+'\" y=\"'+y.toFixed(1)+'\" width=\"'+bw.toFixed(1)+'\" height=\"'+Math.max(0,bh).toFixed(1)+'\" rx=\"4\" fill=\"'+CORES_FAIXA[i]+'\"/>'); if(v>0) g.push('<text x=\"'+(x+bw/2).toFixed(1)+'\" y=\"'+(y-5).toFixed(1)+'\" text-anchor=\"middle\" font-size=\"10\" font-weight=\"700\" fill="var(--chart-value)">'+v+'</text>'); g.push('<text x=\"'+(x+bw/2).toFixed(1)+'\" y=\"'+(H-8)+'\" text-anchor=\"middle\" font-size=\"9.5\" fill="var(--chart-text)">'+f+'</text>'); });
    g.push('</svg>'); return g.join('');
  }
  function svgDonut(fatias, opcoes) {
    opcoes=opcoes||{}; var W=180,H=180,cx=90,cy=90,r=62,sw=20,total=fatias.reduce(function(s,f){return s+(Number(f.valor)||0);},0),circ=2*Math.PI*r,g=[];
    g.push('<svg viewBox=\"0 0 '+W+' '+H+'\" preserveAspectRatio=\"xMidYMid meet\">');
    g.push('<circle cx=\"'+cx+'\" cy=\"'+cy+'\" r=\"'+r+'\" fill=\"none\" stroke=\"#f1f5f9\" stroke-width=\"'+sw+'\"/>');
    if(total>0){ var acc=0; fatias.forEach(function(f){ var v=Number(f.valor)||0; if(v<=0) return; var p=(v/total)*circ; g.push('<circle cx=\"'+cx+'\" cy=\"'+cy+'\" r=\"'+r+'\" fill=\"none\" stroke=\"'+f.cor+'\" stroke-width=\"'+sw+'\" stroke-dasharray=\"'+p.toFixed(2)+' '+(circ-p).toFixed(2)+'\" stroke-dashoffset=\"'+(-acc).toFixed(2)+'\" transform=\"rotate(-90 '+cx+' '+cy+')\"/>'); acc+=p; }); }
    g.push('<text x=\"'+cx+'\" y=\"'+(cy+1)+'\" text-anchor=\"middle\" font-size=\"25\" font-weight=\"800\" fill="var(--chart-center)">'+total+'</text>');
    g.push('<text x=\"'+cx+'\" y=\"'+(cy+17)+'\" text-anchor=\"middle\" font-size=\"10\" fill="var(--chart-text)">'+Ui.escaparHtml(opcoes.centro||'itens')+'</text>');
    g.push('</svg>'); return g.join('');
  }

  /* ---------- PDF ---------- */
  async function exportarPdf(container) {
    var btn = container.querySelector('[data-pdf-relatorio]');
    if (btn) btn.disabled = true;
    try {
      var dados = container._relDados;
      if (!dados || dados.aluno.id !== selecao.alunoId || String(dados.turma.id) !== String(selecao.turmaId)) dados = await obterDados(selecao.turmaId, selecao.alunoId);
      gerarPdf(dados);
      Ui.toast('PDF do relatório gerado.', 'sucesso');
    } catch (erro) {
      Ui.toast(erro.message || 'Não foi possível gerar o PDF.', 'erro');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function gerarPdf(dados) {
    var t = dados.turma, a = dados.aluno, st = dados.stats;
    var doc = Pdf.criar({ largura: 842, altura: 595, margem: 40 });
    function cabecalho(cont) {
      doc.texto(40, 40, 'Relatório anual do aluno' + (cont ? ' (continuação)' : ''), { tamanho: 18, negrito: true, cor: '#0f172a' });
      doc.texto(40, 62, String(a.nome || ''), { tamanho: 13, negrito: true, cor: '#1e293b' });
      doc.texto(40, 80, String(t.nome || '') + ' · Ano ' + String(t.ano || '') + ' · Média geral: ' + Ui.formatarNota(a.mediaGeral), { tamanho: 10, cor: '#475569' });
      doc.texto(802, 40, 'Emitido em ' + new Date().toLocaleDateString('pt-BR'), { tamanho: 9, cor: '#64748b', alinhamento: 'direita' });
      doc.regua(40, 802, 96, { cor: '#cbd5e1', largura: 0.8 });
      doc.y = 108;
    }
    cabecalho(false);

    // KPIs
    secaoTitulo(doc, cabecalho, 'Estatísticas gerais');
    var kpis = [
      ['Média geral', Ui.formatarNota(st.geral.media)], ['Mediana', Ui.formatarNota(st.geral.mediana)], ['Desvio padrão', Ui.formatarNota(st.geral.dp)],
      ['Melhor matéria', st.melhor ? st.melhor.nome + ' ('+Ui.formatarNota(st.melhor.mediaFinal)+')' : '—'],
      ['Pior matéria', st.pior ? st.pior.nome + ' ('+Ui.formatarNota(st.pior.mediaFinal)+')' : '—'],
      ['Avaliações', st.notas.lancadas + '/' + st.notas.total], ['Matérias >= 7,0', String(st.acimaMedia)], ['Matérias < 5,0', String(st.abaixo5)],
      ['Rec. 1º sem. (mat.)', String(st.recuperacao.semestre1)], ['Rec. 2º sem. (mat.)', String(st.recuperacao.semestre2)]
    ];
    pdfKpis(doc, cabecalho, kpis);

    // Charts
    secaoTitulo(doc, cabecalho, 'Gráficos');
    pdfGraficoLinha(doc, cabecalho, 'Evolução por bimestre', ['1º bim','2º bim','3º bim','4º bim'], st.evolucao.map(function(e){return e.media;}));
    pdfGraficoBarras(doc, cabecalho, 'Médias finais por matéria', st.materias.map(function(m){ return { nome: m.nome, valor: m.mediaFinal }; }));
    pdfGraficoDistribuicao(doc, cabecalho, 'Distribuição (' + st.distribuicaoBase + ')', st.distribuicao);
    pdfGraficoSituacoes(doc, cabecalho, 'Situação por matéria', st.situacoes);

    // Stats table
    secaoTitulo(doc, cabecalho, 'Resumo estatístico detalhado');
    pdfTabelaStats(doc, cabecalho, st);

    // Materias detail
    secaoTitulo(doc, cabecalho, 'Detalhamento por matéria e avaliações');
    dados.materias.forEach(function (materia) {
      var m = dados.aluno.materias[materia.id] || {}, sit = dados.situacoes[materia.id] || '';
      garantir(doc, 30, cabecalho);
      var topM = doc.bloco(24);
      doc.retangulo(40, topM, 762, 20, '#e0e7ff');
      doc.texto(48, topM + 5, materia.nome, { tamanho: 11, negrito: true, cor: '#312e81', largura: 450 });
      doc.texto(795, topM + 5, 'Final: ' + Ui.formatarNota(m.mediaFinal) + ' · ' + rotuloSituacao(sit), { tamanho: 8.5, cor: '#4338ca', alinhamento: 'direita', largura: 290 });
      [1,2,3,4].forEach(function(bim){
        var grade = dados.grades[materia.id] ? dados.grades[materia.id][bim] : null;
        var avaliacoes = grade && grade.avaliacoes ? grade.avaliacoes : [];
        var notas = grade && grade.notas ? grade.notas : {};
        var calcBim = m.bimestres ? m.bimestres[bim] : null;
        var mediaBim = valorBimestre(calcBim);
        garantir(doc, 20, cabecalho);
        var topB = doc.bloco(16);
        doc.texto(46, topB + 3, bim + 'º bimestre', { tamanho: 9.5, negrito: true, cor: '#0f172a' });
        doc.texto(802, topB + 3, 'Média: ' + (mediaBim == null ? '—' : Ui.formatarNota(mediaBim)), { tamanho: 9, cor: '#334155', alinhamento: 'direita' });
        if (!avaliacoes.length) { garantir(doc,14,cabecalho); var tv=doc.bloco(12); doc.texto(52, tv+2, 'Nenhuma avaliação cadastrada.', { tamanho:8.5, cor:'#64748b' }); return; }
        garantir(doc,18,cabecalho); var th=doc.bloco(16); doc.retangulo(40,th,762,14,'#f1f5f9');
        doc.texto(46,th+2,'Avaliação',{tamanho:8,negrito:true,cor:'#475569'}); doc.texto(560,th+2,'Peso',{tamanho:8,negrito:true,cor:'#475569',alinhamento:'direita'}); doc.texto(760,th+2,'Nota',{tamanho:8,negrito:true,cor:'#475569',alinhamento:'direita'});
        avaliacoes.forEach(function(av){
          garantir(doc,15,cabecalho); var chave=a.id+':'+av.id; var v=Object.prototype.hasOwnProperty.call(notas,chave)?notas[chave]:null;
          var top=doc.bloco(14); doc.texto(46,top+2,av.nome,{tamanho:8.8,cor:'#0f172a',largura:430}); doc.texto(560,top+2,formatarPercentual(av.peso),{tamanho:8.8,cor:'#0f172a',alinhamento:'direita'}); doc.texto(760,top+2,v==null||v===''?'—':Ui.formatarNota(v),{tamanho:8.8,cor:'#0f172a',alinhamento:'direita'}); doc.regua(40,802,top+14,{cor:'#e2e8f0',largura:0.5});
        });
        doc.y += 4;
      });
      doc.y += 8;
    });

    doc.rodapes = function (pagina, total) {
      doc.texto(40, 564, 'Sistema de Notas · Relatório anual do aluno', { tamanho: 7.5, cor: '#64748b' });
      doc.texto(802, 564, 'Página ' + pagina + ' de ' + total, { tamanho: 7.5, cor: '#64748b', alinhamento: 'direita' });
      doc.regua(40, 802, 561, { cor: '#e2e8f0', largura: 0.7 });
    };
    Pdf.baixar(doc, 'relatorio-' + slug(a.nome) + '.pdf');
  }

  function secaoTitulo(doc, cabecalho, texto) {
    garantir(doc, 28, cabecalho);
    var y = doc.bloco(24);
    doc.retangulo(40, y, 762, 18, '#f8fafc');
    doc.texto(48, y + 4, texto, { tamanho: 11, negrito: true, cor: '#1e293b' });
  }

  function pdfKpis(doc, cabecalho, itens) {
    garantir(doc, 54, cabecalho);
    var top = doc.bloco(48); var colW = 152.4;
    itens.slice(0,5).forEach(function(it, i){ var x=40+i*colW; doc.retangulo(x,top,colW-4,42,'#f1f5f9'); doc.texto(x+6,top+6,it[0],{tamanho:7.5,cor:'#64748b',largura:colW-16}); doc.texto(x+6,top+22,String(it[1]),{tamanho:10,negrito:true,cor:'#0f172a',largura:colW-16}); });
    garantir(doc, 54, cabecalho);
    var top2 = doc.bloco(48);
    itens.slice(5,10).forEach(function(it, i){ var x=40+i*colW; doc.retangulo(x,top2,colW-4,42,'#f1f5f9'); doc.texto(x+6,top2+6,it[0],{tamanho:7.5,cor:'#64748b',largura:colW-16}); doc.texto(x+6,top2+22,String(it[1]),{tamanho:10,negrito:true,cor:'#0f172a',largura:colW-16}); });
    doc.y += 6;
  }

  function pdfGraficoLinha(doc, cabecalho, titulo, labels, valores) {
    garantir(doc, 150, cabecalho);
    var top = doc.bloco(145); var x0=70, y0=top+28, w=500, h=90;
    doc.texto(48, top+6, titulo, { tamanho: 10, negrito:true, cor:'#334155' });
    doc.retangulo(x0, y0, w, h, '#ffffff');
    for(var i=0;i<=5;i++){ var yy=y0+h-(i/5)*h; doc.regua(x0,x0+w,yy,{cor:'#e2e8f0',largura:0.5}); doc.texto(x0-6,yy-4,String(i*2),{tamanho:7,cor:'#64748b',alinhamento:'direita'}); }
    var yc=y0+h-(5/10)*h; doc.regua(x0,x0+w,yc,{cor:'#fca5a5',largura:0.7});
    var pts = valores.map(function(v,i){ var px=x0+(labels.length===1?w/2:(i/(labels.length-1))*w); var pv=(v===null||v===undefined||!isFinite(Number(v)))?null:Number(v); var py=pv===null?null:y0+h-(Math.min(Math.max(pv,0),10)/10)*h; return {x:px,y:py,v:pv}; });
    for(var j=1;j<pts.length;j++){ var p1=pts[j-1], p2=pts[j]; if(p1.y!==null&&p2.y!==null){ pdfLinha(doc,p1.x,p1.y,p2.x,p2.y,'#4f46e5',1.5); } }
    pts.forEach(function(p,i){ if(p.y!==null){ pdfCirculo(doc,p.x,p.y,2.5,'#4f46e5'); doc.texto(p.x,p.y-12,Ui.formatarNota(p.v),{tamanho:7.5,negrito:true,cor:'#4f46e5',alinhamento:'centro'}); } doc.texto(p.x,y0+h+6,labels[i],{tamanho:8,cor:'#475569',alinhamento:'centro'}); });
    doc.y += 4;
  }

  function pdfGraficoBarras(doc, cabecalho, titulo, itens) {
    var validos = (itens||[]).filter(function(i){ return i.valor!==null && i.valor!==undefined && isFinite(Number(i.valor)); });
    var alt = Math.max(90, validos.length * 22 + 50);
    garantir(doc, alt + 10, cabecalho);
    var top = doc.bloco(alt); var x0=170, y0=top+28, w=560, rowH=20;
    doc.texto(48, top+6, titulo, { tamanho: 10, negrito:true, cor:'#334155' });
    for(var i=0;i<=5;i++){ var xx=x0+(i/5)*w; doc.regua(xx,xx,y0,{cor:'#e2e8f0',largura:0.3}); doc.regua(xx,xx,y0+validos.length*rowH,{cor:'#e2e8f0',largura:0.3}); doc.texto(xx,y0+validos.length*rowH+4,String(i*2),{tamanho:7,cor:'#64748b',alinhamento:'centro'}); }
    var xc=x0+(5/10)*w; pdfLinha(doc,xc,y0,xc,y0+validos.length*rowH,'#fca5a5',0.7);
    validos.forEach(function(it,idx){ var yy=y0+idx*rowH+4; var val=Math.min(Math.max(Number(it.valor),0),10); var bw=(val/10)*w; var cor=val<5?'#ef4444':(val<7?'#f59e0b':'#10b981');
      doc.texto(x0-6,yy+2,it.nome.length>22?it.nome.slice(0,21)+'…':it.nome,{tamanho:8,cor:'#334155',alinhamento:'direita',largura:120});
      doc.retangulo(x0,yy,w,12,'#f1f5f9'); if(bw>0) doc.retangulo(x0,yy,bw,12,cor);
      doc.texto(x0+w+6,yy+2,Ui.formatarNota(val),{tamanho:8,negrito:true,cor:'#334155'});
    });
    if(!validos.length) doc.texto(x0,y0+10,'Sem dados de médias finais.',{tamanho:9,cor:'#64748b'});
  }

  function pdfGraficoDistribuicao(doc, cabecalho, titulo, dist) {
    garantir(doc, 150, cabecalho);
    var top = doc.bloco(145), x0=70, y0=top+28, w=360, h=90;
    doc.texto(48, top+6, titulo, { tamanho:10, negrito:true, cor:'#334155' });
    var max = Math.max(1, Math.max.apply(null, FAIXAS.map(function(f){return dist[f]||0;})));
    for(var i=0;i<=4;i++){ var yy=y0+h-(i/4)*h; doc.regua(x0,x0+w,yy,{cor:'#e2e8f0',largura:0.5}); doc.texto(x0-6,yy-4,String(Math.round(max*i/4)),{tamanho:7,cor:'#64748b',alinhamento:'direita'}); }
    var bw = w/FAIXAS.length - 14;
    FAIXAS.forEach(function(f,i){ var v=dist[f]||0, bh=(v/max)*h, bx=x0+i*(w/FAIXAS.length)+7, by=y0+h-bh; doc.retangulo(bx,by,bw,Math.max(0,bh),CORES_FAIXA[i]); if(v>0) doc.texto(bx+bw/2,by-10,String(v),{tamanho:8,negrito:true,cor:'#334155',alinhamento:'centro'}); doc.texto(bx+bw/2,y0+h+6,f,{tamanho:8,cor:'#475569',alinhamento:'centro'}); });
  }

  function pdfGraficoSituacoes(doc, cabecalho, titulo, s) {
    garantir(doc, 110, cabecalho);
    var top = doc.bloco(105);
    doc.texto(48, top+6, titulo, { tamanho:10, negrito:true, cor:'#334155' });
    var itens = [
      ['Aprovado', s.aprovado, '#10b981'], ['Aprov. conselho', s.conselho_aprov, '#34d399'],
      ['Reprovado', s.reprovado, '#ef4444'], ['Repr. conselho', s.conselho_repr, '#f87171'],
      ['Repr. frequência', s.freq, '#f59e0b'], ['Repr. nota', s.nota, '#8b5cf6'], ['Sem situação', s.indefinido, '#94a3b8']
    ];
    var x=48, y=top+30;
    itens.forEach(function(it, i){ var col=i%4, row=Math.floor(i/4); var ix=x+col*185, iy=y+row*22; doc.retangulo(ix,iy,10,10,it[2]); doc.texto(ix+14,iy+1,it[0]+': '+it[1],{tamanho:9,cor:'#334155'}); });
  }

  function pdfTabelaStats(doc, cabecalho, st) {
    var g=st.geral, n=st.notas;
    var linhas = [
      ['Média das médias finais', fmt(g.media)], ['Mediana (médias finais)', fmt(g.mediana)], ['Desvio padrão (médias finais)', fmt(g.dp)],
      ['Mínima (média final)', fmt(g.min)], ['Máxima (média final)', fmt(g.max)], ['Q1 (médias finais)', fmt(g.q1)], ['Q3 (médias finais)', fmt(g.q3)],
      ['Avaliações lançadas/total', n.lancadas+' / '+n.total], ['Média das notas individuais', fmt(n.media)], ['Mediana das notas', fmt(n.mediana)],
      ['Desvio padrão (notas)', fmt(n.dp)], ['Menor nota individual', fmt(n.min)], ['Maior nota individual', fmt(n.max)]
    ];
    linhas.forEach(function(l){ garantir(doc,16,cabecalho); var top=doc.bloco(16); doc.texto(48,top+3,l[0],{tamanho:9,cor:'#0f172a'}); doc.texto(760,top+3,l[1],{tamanho:9,negrito:true,cor:'#0f172a',alinhamento:'direita'}); doc.regua(40,802,top+15,{cor:'#e2e8f0',largura:0.5}); });
  }

  function pdfLinha(doc, x1,y1,x2,y2,cor,larg) { doc.paginas[doc.paginas.length-1].push((larg||1)+' w '+hexCor(cor)+' RG '+n2(x1)+' '+n2(doc.altura-y1)+' m '+n2(x2)+' '+n2(doc.altura-y2)+' l S'); }
  function pdfCirculo(doc, cx,cy,r,cor) { var k=0.5522847498, ox=r*k, oy=r*k, y=doc.altura-cy; doc.paginas[doc.paginas.length-1].push(hexCor(cor)+' rg '+n2(cx-r)+' '+n2(y)+' m '+n2(cx-r)+' '+n2(y+oy)+' '+n2(cx-ox)+' '+n2(y+r)+' '+n2(cx)+' '+n2(y+r)+' c '+n2(cx+ox)+' '+n2(y+r)+' '+n2(cx+r)+' '+n2(y+oy)+' '+n2(cx+r)+' '+n2(y)+' c '+n2(cx+r)+' '+n2(y-oy)+' '+n2(cx+ox)+' '+n2(y-r)+' '+n2(cx)+' '+n2(y-r)+' c '+n2(cx-ox)+' '+n2(y-r)+' '+n2(cx-r)+' '+n2(y-oy)+' '+n2(cx-r)+' '+n2(y)+' c f'); }
  function hexCor(hex){ hex=String(hex||'#000000').replace('#',''); if(hex.length===3) hex=hex[0]+hex[0]+hex[1]+hex[1]+hex[2]+hex[2]; return [parseInt(hex.slice(0,2),16)/255,parseInt(hex.slice(2,4),16)/255,parseInt(hex.slice(4,6),16)/255].map(function(n){return (Math.round(n*1000)/1000).toString();}).join(' '); }
  function n2(v){ var n=Math.round(Number(v)*100)/100; return isFinite(n)?String(n):'0'; }
  function fmt(v){ return (v===null||v===undefined||v===''||!isFinite(Number(v))) ? '—' : Ui.formatarNota(v); }

  /* ---------- helpers ---------- */
  function valorBimestre(calc) {
    if (!calc) return null;
    if (calc.manual) return calc.media;
    if (calc.mediaComZeroExata !== null && calc.mediaComZeroExata !== undefined) return calc.mediaComZeroExata;
    if (calc.mediaExata !== null && calc.mediaExata !== undefined) return calc.mediaExata;
    return calc.media;
  }
  function garantir(doc, h, cabecalho) { if (doc.y + h > doc.altura - doc.margem) { doc.novaPagina(); cabecalho(true); } }
  function rotuloSituacao(valor) { var mapa = { aprovado:'Aprovado', reprovado:'Reprovado', aprovado_conselho:'Aprovado pelo conselho', reprovado_conselho:'Reprovado pelo conselho', reprovado_frequencia:'Reprovado por frequência', reprovado_nota:'Reprovado por nota' }; return mapa[valor] || '—'; }
  function formatarPercentual(valor) { var numero = Number(valor) || 0; return String(Math.round(numero * 10) / 10).replace('.', ',') + '%'; }
  function slug(texto) { return String(texto || 'aluno').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'aluno'; }
  function naTela(container) { try { return !!(container && document.body.contains(container) && Estado.rota.view === 'relatorio'); } catch (e) { return false; } }

  return { render: render };
})();
