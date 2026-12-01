/**
 * Tela "Boletim individual": gera o boletim de um aluno em PDF.
 * Somente leitura: não altera dados cadastrados.
 */
var BoletimIndividualView = (function () {
  var selecao = { turmaId: '', alunoId: '' };
  var cache = { turmaId: '', resumo: null, situacoes: {} };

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
          '<h1 class="page-title">Boletim individual</h1>' +
          '<p class="page-subtitle">Selecione a turma e o aluno para visualizar e exportar o boletim em PDF.</p>' +
        '</div>' +
        '<div class="page-actions no-print">' +
          '<button type="button" class="btn btn-primary" data-pdf-boletim-individual disabled>' +
            Ui.icone('download') + 'Exportar PDF' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-body tight">' +
          '<div class="toolbar">' +
            campoTurma(turmas) +
            '<div class="field" style="min-width:260px; flex:1 1 320px">' +
              '<label class="label" for="bi-aluno">Aluno</label>' +
              '<select class="select" id="bi-aluno" disabled>' +
                '<option value="">Selecione uma turma primeiro</option>' +
              '</select>' +
            '</div>' +
            '<div class="spacer"></div>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-atualizar-bi>' +
              Ui.icone('refresh') + 'Atualizar' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="bi-conteudo">' +
        Ui.vazio({
          icone: 'sheet',
          titulo: 'Selecione um aluno',
          texto: 'O boletim individual será exibido aqui com opção de exportar em PDF.'
        }) +
      '</div>'
    );
  }

  function campoTurma(turmas) {
    var opcoes = turmas.map(function (turma) {
      return '<option value="' + Ui.escaparHtml(turma.id) + '"' +
        (turma.id === selecao.turmaId ? ' selected' : '') + '>' +
        Ui.escaparHtml(turma.nome) + ' — ' + turma.ano + '</option>';
    }).join('');
    return (
      '<div class="field" style="min-width:240px; flex:1 1 280px">' +
        '<label class="label" for="bi-turma">Turma</label>' +
        '<select class="select" id="bi-turma"' + (turmas.length ? '' : ' disabled') + '>' +
          (opcoes || '<option value="">Nenhuma turma cadastrada</option>') +
        '</select>' +
      '</div>'
    );
  }

  function ligar(container) {
    var turmaSel = container.querySelector('#bi-turma');
    var alunoSel = container.querySelector('#bi-aluno');
    var btnAtualizar = container.querySelector('[data-atualizar-bi]');
    var btnPdf = container.querySelector('[data-pdf-boletim-individual]');

    if (turmaSel) {
      turmaSel.addEventListener('change', function () {
        selecao.turmaId = turmaSel.value;
        selecao.alunoId = '';
        cache = { turmaId: '', resumo: null, situacoes: {} };
        carregarAlunos(container, selecao.turmaId, true);
      });
    }
    if (alunoSel) {
      alunoSel.addEventListener('change', function () {
        selecao.alunoId = alunoSel.value;
        carregarBoletim(container);
      });
    }
    if (btnAtualizar) {
      btnAtualizar.addEventListener('click', function () {
        cache = { turmaId: '', resumo: null, situacoes: {} };
        carregarAlunos(container, selecao.turmaId, true);
      });
    }
    if (btnPdf) {
      btnPdf.addEventListener('click', function () {
        exportarPdf(container);
      });
    }
  }

  async function carregarAlunos(container, turmaId, recarregarBoletim) {
    var alunoSel = container.querySelector('#bi-aluno');
    var btnPdf = container.querySelector('[data-pdf-boletim-individual]');
    var conteudo = container.querySelector('#bi-conteudo');
    if (!turmaId) {
      if (alunoSel) {
        alunoSel.disabled = true;
        alunoSel.innerHTML = '<option value="">Nenhuma turma cadastrada</option>';
      }
      if (btnPdf) btnPdf.disabled = true;
      return;
    }
    if (alunoSel) {
      alunoSel.disabled = true;
      alunoSel.innerHTML = '<option value="">Carregando alunos...</option>';
    }
    try {
      var alunos = await Api.listarAlunos(turmaId);
      if (!naTela(container)) return;
      alunos = (alunos || []).slice().sort(function (a, b) {
        return String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR', { sensitivity: 'base' });
      });
      if (alunoSel) {
        alunoSel.disabled = false;
        alunoSel.innerHTML = '<option value="">Selecione um aluno</option>' +
          alunos.map(function (aluno) {
            return '<option value="' + Ui.escaparHtml(aluno.id) + '"' +
              (aluno.id === selecao.alunoId ? ' selected' : '') + '>' +
              Ui.escaparHtml(aluno.nome) + '</option>';
          }).join('');
        if (selecao.alunoId && !alunos.some(function (a) { return a.id === selecao.alunoId; })) {
          selecao.alunoId = '';
        }
      }
      if (!alunos.length) {
        if (conteudo) {
          conteudo.innerHTML = Ui.vazio({
            icone: 'users',
            titulo: 'Nenhum aluno nesta turma',
            texto: 'Cadastre alunos na turma para gerar o boletim individual.'
          });
        }
        if (btnPdf) btnPdf.disabled = true;
        return;
      }
      if (recarregarBoletim) carregarBoletim(container);
    } catch (erro) {
      if (!naTela(container)) return;
      if (alunoSel) {
        alunoSel.disabled = true;
        alunoSel.innerHTML = '<option value="">Erro ao carregar alunos</option>';
      }
      if (conteudo) {
        conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar os alunos.'), 'erro');
      }
    }
  }

  async function carregarBoletim(container) {
    var conteudo = container.querySelector('#bi-conteudo');
    var btnPdf = container.querySelector('[data-pdf-boletim-individual]');
    if (!selecao.turmaId || !selecao.alunoId) {
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) {
        conteudo.innerHTML = Ui.vazio({
          icone: 'sheet',
          titulo: 'Selecione um aluno',
          texto: 'O boletim individual será exibido aqui com opção de exportar em PDF.'
        });
      }
      return;
    }
    if (conteudo) conteudo.innerHTML = Ui.carregando('Carregando boletim...');
    try {
      var dados = await obterDados(selecao.turmaId);
      if (!naTela(container)) return;
      var aluno = encontrarAluno(dados.resumo, selecao.alunoId);
      if (!aluno) {
        if (btnPdf) btnPdf.disabled = true;
        if (conteudo) conteudo.innerHTML = Ui.alerta('Aluno não encontrado nesta turma.', 'aviso');
        return;
      }
      if (conteudo) conteudo.innerHTML = renderBoletim(dados.resumo, aluno, dados.situacoes);
      if (btnPdf) btnPdf.disabled = false;
    } catch (erro) {
      if (!naTela(container)) return;
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar o boletim.'), 'erro');
    }
  }

  async function obterDados(turmaId) {
    if (cache.turmaId === turmaId && cache.resumo) {
      return { resumo: cache.resumo, situacoes: cache.situacoes };
    }
    var resumo = await Api.obterResumo(turmaId);
    var situacoes = {};
    var materias = (resumo && resumo.materias) || [];
    var boletins = await Promise.all(materias.map(function (materia) {
      return Api.obterBoletim(turmaId, materia.id).then(function (b) {
        return { materiaId: materia.id, boletim: b };
      }).catch(function () {
        return { materiaId: materia.id, boletim: null };
      });
    }));
    boletins.forEach(function (item) {
      situacoes[item.materiaId] = {};
      var alunos = item.boletim && item.boletim.alunos ? item.boletim.alunos : [];
      alunos.forEach(function (a) {
        situacoes[item.materiaId][a.id] = a.situacao || '';
      });
    });
    cache = { turmaId: turmaId, resumo: resumo, situacoes: situacoes };
    return { resumo: resumo, situacoes: situacoes };
  }

  function encontrarAluno(resumo, alunoId) {
    var alunos = (resumo && resumo.alunos) || [];
    for (var i = 0; i < alunos.length; i += 1) {
      if (alunos[i].id === alunoId) return alunos[i];
    }
    return null;
  }

  function renderBoletim(resumo, aluno, situacoes) {
    var materias = (resumo && resumo.materias) || [];
    var turma = resumo.turma || {};
    var linhas = materias.map(function (materia) {
      var item = aluno.materias[materia.id] || {};
      var bims = item.bimestres || {};
      var sit = (situacoes[materia.id] && situacoes[materia.id][aluno.id]) || '';
      return (
        '<tr>' +
          '<td><span class="student-name">' + Ui.escaparHtml(materia.nome) + '</span></td>' +
          [1, 2, 3, 4].map(function (b) {
            return '<td class="center">' + celulaMedia(bims[b]) + '</td>';
          }).join('') +
          '<td class="center">' + celulaFinal(item) + '</td>' +
          '<td class="center">' + Ui.escaparHtml(rotuloSituacao(sit)) + '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div class="card-title">Boletim de ' + Ui.escaparHtml(aluno.nome) + '</div>' +
            '<div class="card-subtitle">' + Ui.escaparHtml(turma.nome || '') + ' · Ano ' + Ui.escaparHtml(String(turma.ano || '')) + '</div>' +
          '</div>' +
          '<div class="row">' +
            Ui.badge('Média geral: ' + Ui.formatarNota(aluno.mediaGeral), 'badge-primary') +
          '</div>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="table">' +
            '<thead><tr>' +
              '<th>Matéria</th>' +
              '<th class="center">1º bim.</th>' +
              '<th class="center">2º bim.</th>' +
              '<th class="center">3º bim.</th>' +
              '<th class="center">4º bim.</th>' +
              '<th class="center">Média final</th>' +
              '<th class="center">Situação</th>' +
            '</tr></thead>' +
            '<tbody>' + (linhas || '<tr><td colspan="7" class="muted">Nenhuma matéria cadastrada.</td></tr>') + '</tbody>' +
          '</table>' +
        '</div>' +
        '<div class="card-footer legend">' +
          'Boletim gerado para consulta e exportação em PDF. Os dados exibidos são somente leitura.' +
        '</div>' +
      '</div>'
    );
  }

  function celulaMedia(calc) {
    if (!calc) return '<span class="media-cell vazia">—</span>';
    var valor = calc.manual ? calc.media : (calc.mediaComZeroExata != null ? calc.mediaComZeroExata : calc.mediaExata);
    if (calc.manual && calc.media != null) valor = calc.media;
    if (!calc.manual && valor == null && calc.mediaExata != null) valor = calc.mediaExata;
    if (valor === null || valor === undefined || valor === '') return '<span class="media-cell vazia">—</span>';
    var parcial = !calc.manual && !calc.completo;
    return '<span class="media-cell ' + (parcial ? 'parcial' : '') + '">' + Ui.formatarNota(valor) + '</span>';
  }

  function celulaFinal(item) {
    var valor = item.mediaFinal;
    if (valor === null || valor === undefined || valor === '') return '<span class="media-cell vazia">—</span>';
    var parcial = !item.mediaFinalManual && !item.completo;
    return '<span class="media-cell ' + (parcial ? 'parcial' : '') + '">' + Ui.formatarNota(valor) + '</span>';
  }

  function rotuloSituacao(valor) {
    var mapa = {
      aprovado: 'Aprovado',
      reprovado: 'Reprovado',
      aprovado_conselho: 'Aprovado pelo conselho',
      reprovado_conselho: 'Reprovado pelo conselho',
      reprovado_frequencia: 'Reprovado por frequência',
      reprovado_nota: 'Reprovado por nota'
    };
    return mapa[valor] || '—';
  }

  async function exportarPdf(container) {
    if (!selecao.turmaId || !selecao.alunoId) return;
    var btn = container.querySelector('[data-pdf-boletim-individual]');
    if (btn) btn.disabled = true;
    try {
      var dados = await obterDados(selecao.turmaId);
      var aluno = encontrarAluno(dados.resumo, selecao.alunoId);
      if (!aluno) throw new Error('Aluno não encontrado.');
      gerarPdf(dados.resumo, aluno, dados.situacoes);
      Ui.toast('PDF do boletim gerado.', 'sucesso');
    } catch (erro) {
      Ui.toast(erro.message || 'Não foi possível gerar o PDF.', 'erro');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function gerarPdf(resumo, aluno, situacoes) {
    var turma = resumo.turma || {};
    var materias = (resumo && resumo.materias) || [];
    var doc = Pdf.criar({ largura: 842, altura: 595, margem: 40 });

    function cabecalho() {
      doc.texto(40, 40, 'Boletim individual', { tamanho: 18, negrito: true, cor: '#0f172a' });
      doc.texto(40, 62, String(aluno.nome || ''), { tamanho: 13, negrito: true, cor: '#1e293b' });
      doc.texto(40, 80, String(turma.nome || '') + ' · Ano ' + String(turma.ano || ''), { tamanho: 10, cor: '#475569' });
      doc.texto(802, 40, 'Emitido em ' + new Date().toLocaleDateString('pt-BR'), { tamanho: 9, cor: '#64748b', alinhamento: 'direita' });
      doc.texto(802, 56, 'Média geral: ' + Ui.formatarNota(aluno.mediaGeral), { tamanho: 10, negrito: true, cor: '#4338ca', alinhamento: 'direita' });
      doc.regua(40, 802, 96, { cor: '#cbd5e1', largura: 0.8 });
      doc.y = 110;
    }

    cabecalho();
    var colunas = [
      { titulo: 'Matéria', largura: 230, alin: 'esquerda' },
      { titulo: '1º bim.', largura: 60, alin: 'direita' },
      { titulo: '2º bim.', largura: 60, alin: 'direita' },
      { titulo: '3º bim.', largura: 60, alin: 'direita' },
      { titulo: '4º bim.', largura: 60, alin: 'direita' },
      { titulo: 'Média final', largura: 80, alin: 'direita' },
      { titulo: 'Situação', largura: 212, alin: 'esquerda' }
    ];

    function xCol(i) {
      var x = 40;
      for (var c = 0; c < i; c += 1) x += colunas[c].largura;
      return x;
    }

    function desenharCabecalhoTabela() {
      var topo = doc.bloco(20);
      doc.retangulo(40, topo, 762, 18, '#f1f5f9');
      colunas.forEach(function (col, i) {
        var x = col.alin === 'direita' ? xCol(i) + col.largura - 6 : xCol(i) + 6;
        doc.texto(x, topo + 4, col.titulo, { tamanho: 8.5, negrito: true, cor: '#475569', alinhamento: col.alin, largura: col.largura - 10 });
      });
      doc.regua(40, 802, doc.y, { cor: '#94a3b8', largura: 0.8 });
    }

    desenharCabecalhoTabela();
    materias.forEach(function (materia) {
      if (doc.y + 18 > doc.altura - doc.margem) {
        doc.novaPagina();
        cabecalho();
        desenharCabecalhoTabela();
      }
      var item = (aluno.materias && aluno.materias[materia.id]) || {};
      var bims = item.bimestres || {};
      var sit = (situacoes[materia.id] && situacoes[materia.id][aluno.id]) || '';
      var topo = doc.bloco(18);
      var base = topo + 4;
      doc.texto(xCol(0) + 6, base, materia.nome, { tamanho: 9, cor: '#0f172a', largura: colunas[0].largura - 10 });
      [1, 2, 3, 4].forEach(function (b, idx) {
        var calc = bims[b];
        var valor = calc ? (calc.manual ? calc.media : (calc.mediaComZeroExata != null ? calc.mediaComZeroExata : calc.mediaExata)) : null;
        if (calc && calc.manual && calc.media != null) valor = calc.media;
        doc.texto(xCol(idx + 1) + colunas[idx + 1].largura - 6, base, valor == null || valor === '' ? '—' : Ui.formatarNota(valor), { tamanho: 9, cor: '#0f172a', alinhamento: 'direita' });
      });
      var mf = item.mediaFinal;
      doc.texto(xCol(5) + colunas[5].largura - 6, base, mf == null || mf === '' ? '—' : Ui.formatarNota(mf), { tamanho: 9, negrito: true, cor: '#1e293b', alinhamento: 'direita' });
      doc.texto(xCol(6) + 6, base, rotuloSituacao(sit), { tamanho: 8.5, cor: '#334155', largura: colunas[6].largura - 10 });
      doc.regua(40, 802, topo + 18, { cor: '#e2e8f0', largura: 0.6 });
    });

    doc.rodapes = function (pagina, total) {
      doc.texto(40, 564, 'Sistema de Notas · Boletim individual', { tamanho: 7.5, cor: '#64748b' });
      doc.texto(802, 564, 'Página ' + pagina + ' de ' + total, { tamanho: 7.5, cor: '#64748b', alinhamento: 'direita' });
      doc.regua(40, 802, 561, { cor: '#e2e8f0', largura: 0.7 });
    };

    var nomeArquivo = 'boletim-' + slug(aluno.nome) + '.pdf';
    Pdf.baixar(doc, nomeArquivo);
  }

  function slug(texto) {
    return String(texto || 'aluno')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'aluno';
  }

  function naTela(container) {
    try {
      return !!(container && document.body.contains(container) && Estado.rota.view === 'boletim-individual');
    } catch (e) {
      return false;
    }
  }

  return { render: render };
})();
