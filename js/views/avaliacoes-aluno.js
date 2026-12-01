/**
 * Tela "Avaliações do aluno": exibe avaliações e notas do aluno por matéria/bimestre.
 * Somente leitura: não altera dados cadastrados.
 */
var AvaliacoesAlunoView = (function () {
  var selecao = { turmaId: '', alunoId: '' };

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
          '<h1 class="page-title">Avaliações do aluno</h1>' +
          '<p class="page-subtitle">Consulte as avaliações e notas de um aluno e exporte em PDF.</p>' +
        '</div>' +
        '<div class="page-actions no-print">' +
          '<button type="button" class="btn btn-primary" data-pdf-avaliacoes-aluno disabled>' +
            Ui.icone('download') + 'Exportar PDF' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-body tight">' +
          '<div class="toolbar">' +
            campoTurma(turmas) +
            '<div class="field" style="min-width:260px; flex:1 1 320px">' +
              '<label class="label" for="aa-aluno">Aluno</label>' +
              '<select class="select" id="aa-aluno" disabled>' +
                '<option value="">Selecione uma turma primeiro</option>' +
              '</select>' +
            '</div>' +
            '<div class="spacer"></div>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-atualizar-aa>' +
              Ui.icone('refresh') + 'Atualizar' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="aa-conteudo">' +
        Ui.vazio({
          icone: 'clipboard',
          titulo: 'Selecione um aluno',
          texto: 'As avaliações e notas do aluno serão exibidas aqui com opção de exportar em PDF.'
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
        '<label class="label" for="aa-turma">Turma</label>' +
        '<select class="select" id="aa-turma"' + (turmas.length ? '' : ' disabled') + '>' +
          (opcoes || '<option value="">Nenhuma turma cadastrada</option>') +
        '</select>' +
      '</div>'
    );
  }

  function ligar(container) {
    var turmaSel = container.querySelector('#aa-turma');
    var alunoSel = container.querySelector('#aa-aluno');
    var btnAtualizar = container.querySelector('[data-atualizar-aa]');
    var btnPdf = container.querySelector('[data-pdf-avaliacoes-aluno]');

    if (turmaSel) {
      turmaSel.addEventListener('change', function () {
        selecao.turmaId = turmaSel.value;
        selecao.alunoId = '';
        carregarAlunos(container, selecao.turmaId, true);
      });
    }
    if (alunoSel) {
      alunoSel.addEventListener('change', function () {
        selecao.alunoId = alunoSel.value;
        carregarAvaliacoes(container);
      });
    }
    if (btnAtualizar) {
      btnAtualizar.addEventListener('click', function () {
        carregarAlunos(container, selecao.turmaId, true);
      });
    }
    if (btnPdf) {
      btnPdf.addEventListener('click', function () {
        exportarPdf(container);
      });
    }
  }

  async function carregarAlunos(container, turmaId, recarregar) {
    var alunoSel = container.querySelector('#aa-aluno');
    var btnPdf = container.querySelector('[data-pdf-avaliacoes-aluno]');
    var conteudo = container.querySelector('#aa-conteudo');
    if (!turmaId) {
      if (alunoSel) { alunoSel.disabled = true; alunoSel.innerHTML = '<option value="">Nenhuma turma cadastrada</option>'; }
      if (btnPdf) btnPdf.disabled = true;
      return;
    }
    if (alunoSel) { alunoSel.disabled = true; alunoSel.innerHTML = '<option value="">Carregando alunos...</option>'; }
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
        if (selecao.alunoId && !alunos.some(function (a) { return a.id === selecao.alunoId; })) selecao.alunoId = '';
      }
      if (!alunos.length) {
        if (conteudo) conteudo.innerHTML = Ui.vazio({ icone: 'users', titulo: 'Nenhum aluno nesta turma', texto: 'Cadastre alunos na turma para consultar avaliações.' });
        if (btnPdf) btnPdf.disabled = true;
        return;
      }
      if (recarregar) carregarAvaliacoes(container);
    } catch (erro) {
      if (!naTela(container)) return;
      if (alunoSel) { alunoSel.disabled = true; alunoSel.innerHTML = '<option value="">Erro ao carregar alunos</option>'; }
      if (conteudo) conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar os alunos.'), 'erro');
    }
  }

  async function carregarAvaliacoes(container) {
    var conteudo = container.querySelector('#aa-conteudo');
    var btnPdf = container.querySelector('[data-pdf-avaliacoes-aluno]');
    if (!selecao.turmaId || !selecao.alunoId) {
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) conteudo.innerHTML = Ui.vazio({ icone: 'clipboard', titulo: 'Selecione um aluno', texto: 'As avaliações e notas do aluno serão exibidas aqui com opção de exportar em PDF.' });
      return;
    }
    if (conteudo) conteudo.innerHTML = Ui.carregando('Carregando avaliações...');
    try {
      var dados = await obterDados(selecao.turmaId, selecao.alunoId);
      if (!naTela(container)) return;
      if (conteudo) conteudo.innerHTML = renderAvaliacoes(dados);
      if (btnPdf) btnPdf.disabled = false;
      container._aaDados = dados;
    } catch (erro) {
      if (!naTela(container)) return;
      if (btnPdf) btnPdf.disabled = true;
      if (conteudo) conteudo.innerHTML = Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar as avaliações.'), 'erro');
    }
  }

  async function obterDados(turmaId, alunoId) {
    var turma = await Api.obterTurma(turmaId);
    var alunos = await Api.listarAlunos(turmaId);
    var aluno = null;
    (alunos || []).forEach(function (a) { if (a.id === alunoId) aluno = a; });
    if (!aluno) throw new Error('Aluno não encontrado.');
    var materias = (turma && turma.materias) || [];
    var bimestres = [1, 2, 3, 4];

    var tarefas = [];
    materias.forEach(function (materia) {
      bimestres.forEach(function (bimestre) {
        tarefas.push(Api.obterGrade(turmaId, materia.id, bimestre).then(function (grade) {
          return { materia: materia, bimestre: bimestre, grade: grade };
        }).catch(function () {
          return { materia: materia, bimestre: bimestre, grade: null };
        }));
      });
    });
    var resultados = await Promise.all(tarefas);
    return { turma: turma, aluno: aluno, resultados: resultados };
  }

  function renderAvaliacoes(dados) {
    var aluno = dados.aluno;
    var turma = dados.turma;
    var grupos = {};
    (dados.resultados || []).forEach(function (item) {
      var mid = item.materia.id;
      if (!grupos[mid]) grupos[mid] = { materia: item.materia, bimestres: {} };
      grupos[mid].bimestres[item.bimestre] = item.grade;
    });

    var materias = (turma.materias || []);
    var htmlMaterias = materias.map(function (materia) {
      var grupo = grupos[materia.id];
      var blocos = [1, 2, 3, 4].map(function (bim) {
        return blocoBimestre(grupo ? grupo.bimestres[bim] : null, aluno.id, bim);
      }).join('');
      return (
        '<div class="card" style="margin-bottom:16px">' +
          '<div class="card-header">' +
            '<div>' +
              '<div class="card-title">' + Ui.escaparHtml(materia.nome) + '</div>' +
              '<div class="card-subtitle">Avaliações e notas por bimestre</div>' +
            '</div>' +
          '</div>' +
          '<div class="card-body">' + blocos + '</div>' +
        '</div>'
      );
    }).join('');

    return (
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-body tight">' +
          '<div class="row" style="justify-content:space-between; gap:10px; flex-wrap:wrap">' +
            '<div><strong>' + Ui.escaparHtml(aluno.nome) + '</strong><div class="muted small">' + Ui.escaparHtml(turma.nome) + ' · Ano ' + Ui.escaparHtml(String(turma.ano)) + '</div></div>' +
            Ui.badge('Somente leitura', 'badge-muted') +
          '</div>' +
        '</div>' +
      '</div>' +
      (htmlMaterias || Ui.vazio({ icone: 'book', titulo: 'Sem matérias', texto: 'Esta turma não possui matérias cadastradas.' }))
    );
  }

  function blocoBimestre(grade, alunoId, bimestre) {
    var avaliacoes = grade && grade.avaliacoes ? grade.avaliacoes : [];
    var notas = grade && grade.notas ? grade.notas : {};
    var media = grade && grade.medias && grade.medias[alunoId] ? grade.medias[alunoId] : null;
    var linhas = avaliacoes.map(function (av) {
      var chave = alunoId + ':' + av.id;
      var valor = Object.prototype.hasOwnProperty.call(notas, chave) ? notas[chave] : null;
      return (
        '<tr>' +
          '<td>' + Ui.escaparHtml(av.nome) + '</td>' +
          '<td class="center">' + formatarPercentual(av.peso) + '</td>' +
          '<td class="center">' + (valor === null || valor === undefined || valor === '' ? '—' : Ui.formatarNota(valor)) + '</td>' +
        '</tr>'
      );
    }).join('');

    var mediaTexto = '—';
    if (media) {
      var exibida = media.manual ? media.media : (media.mediaComZeroExata != null ? media.mediaComZeroExata : media.mediaAutomatica);
      if (exibida !== null && exibida !== undefined && exibida !== '') mediaTexto = Ui.formatarNota(exibida) + (media.manual ? ' (manual)' : (!media.completo ? ' (parcial)' : ''));
    }

    return (
      '<div style="margin-bottom:18px">' +
        '<div class="row" style="justify-content:space-between; margin-bottom:8px; gap:8px; flex-wrap:wrap">' +
          '<strong>' + bimestre + 'º bimestre</strong>' +
          '<span class="muted small">Média: ' + Ui.escaparHtml(mediaTexto) + '</span>' +
        '</div>' +
        (avaliacoes.length
          ? '<div class="table-wrap"><table class="table"><thead><tr><th>Avaliação</th><th class="center">Peso</th><th class="center">Nota</th></tr></thead><tbody>' + linhas + '</tbody></table></div>'
          : '<div class="muted small">Nenhuma avaliação cadastrada neste bimestre.</div>') +
      '</div>'
    );
  }

  async function exportarPdf(container) {
    var btn = container.querySelector('[data-pdf-avaliacoes-aluno]');
    if (btn) btn.disabled = true;
    try {
      var dados = container._aaDados;
      if (!dados || dados.aluno.id !== selecao.alunoId || String(dados.turma.id) !== String(selecao.turmaId)) {
        dados = await obterDados(selecao.turmaId, selecao.alunoId);
      }
      gerarPdf(dados);
      Ui.toast('PDF de avaliações gerado.', 'sucesso');
    } catch (erro) {
      Ui.toast(erro.message || 'Não foi possível gerar o PDF.', 'erro');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function gerarPdf(dados) {
    var turma = dados.turma;
    var aluno = dados.aluno;
    var doc = Pdf.criar({ largura: 842, altura: 595, margem: 40 });

    function cabecalho(continuacao) {
      doc.texto(40, 40, 'Avaliações do aluno' + (continuacao ? ' (continuação)' : ''), { tamanho: 18, negrito: true, cor: '#0f172a' });
      doc.texto(40, 62, String(aluno.nome || ''), { tamanho: 13, negrito: true, cor: '#1e293b' });
      doc.texto(40, 80, String(turma.nome || '') + ' · Ano ' + String(turma.ano || ''), { tamanho: 10, cor: '#475569' });
      doc.texto(802, 40, 'Emitido em ' + new Date().toLocaleDateString('pt-BR'), { tamanho: 9, cor: '#64748b', alinhamento: 'direita' });
      doc.regua(40, 802, 96, { cor: '#cbd5e1', largura: 0.8 });
      doc.y = 108;
    }

    cabecalho(false);

    var grupos = {};
    (dados.resultados || []).forEach(function (item) {
      var mid = item.materia.id;
      if (!grupos[mid]) grupos[mid] = { materia: item.materia, bimestres: {} };
      grupos[mid].bimestres[item.bimestre] = item.grade;
    });

    (turma.materias || []).forEach(function (materia) {
      var grupo = grupos[materia.id];
      garantirEspaco(doc, 36, cabecalho);
      var topoMateria = doc.bloco(24);
      doc.retangulo(40, topoMateria, 762, 20, '#e0e7ff');
      doc.texto(48, topoMateria + 5, materia.nome, { tamanho: 11, negrito: true, cor: '#312e81' });

      [1, 2, 3, 4].forEach(function (bim) {
        var grade = grupo ? grupo.bimestres[bim] : null;
        var avaliacoes = grade && grade.avaliacoes ? grade.avaliacoes : [];
        var notas = grade && grade.notas ? grade.notas : {};
        var media = grade && grade.medias && grade.medias[aluno.id] ? grade.medias[aluno.id] : null;
        var mediaTexto = '—';
        if (media) {
          var exibida = media.manual ? media.media : (media.mediaComZeroExata != null ? media.mediaComZeroExata : media.mediaAutomatica);
          if (exibida !== null && exibida !== undefined && exibida !== '') mediaTexto = Ui.formatarNota(exibida) + (media.manual ? ' (manual)' : (!media.completo ? ' (parcial)' : ''));
        }

        garantirEspaco(doc, 42, cabecalho);
        var topoBim = doc.bloco(18);
        doc.texto(46, topoBim + 3, bim + 'º bimestre', { tamanho: 9.5, negrito: true, cor: '#0f172a' });
        doc.texto(802, topoBim + 3, 'Média: ' + mediaTexto, { tamanho: 9, cor: '#334155', alinhamento: 'direita' });

        if (!avaliacoes.length) {
          garantirEspaco(doc, 16, cabecalho);
          var topoVazio = doc.bloco(14);
          doc.texto(52, topoVazio + 2, 'Nenhuma avaliação cadastrada neste bimestre.', { tamanho: 8.5, cor: '#64748b' });
          return;
        }

        garantirEspaco(doc, 20, cabecalho);
        desenharCabecalhoTabela(doc);
        avaliacoes.forEach(function (av) {
          garantirEspaco(doc, 16, cabecalho);
          var chave = aluno.id + ':' + av.id;
          var valor = Object.prototype.hasOwnProperty.call(notas, chave) ? notas[chave] : null;
          var topo = doc.bloco(16);
          var base = topo + 3.5;
          doc.texto(46, base, av.nome, { tamanho: 9, cor: '#0f172a', largura: 430 });
          doc.texto(560, base, formatarPercentual(av.peso), { tamanho: 9, cor: '#0f172a', alinhamento: 'direita' });
          doc.texto(760, base, valor === null || valor === undefined || valor === '' ? '—' : Ui.formatarNota(valor), { tamanho: 9, cor: '#0f172a', alinhamento: 'direita' });
          doc.regua(40, 802, topo + 16, { cor: '#e2e8f0', largura: 0.6 });
        });
        doc.y += 6;
      });
      doc.y += 8;
    });

    doc.rodapes = function (pagina, total) {
      doc.texto(40, 564, 'Sistema de Notas · Avaliações do aluno', { tamanho: 7.5, cor: '#64748b' });
      doc.texto(802, 564, 'Página ' + pagina + ' de ' + total, { tamanho: 7.5, cor: '#64748b', alinhamento: 'direita' });
      doc.regua(40, 802, 561, { cor: '#e2e8f0', largura: 0.7 });
    };

    Pdf.baixar(doc, 'avaliacoes-' + slug(aluno.nome) + '.pdf');
  }

  function desenharCabecalhoTabela(doc) {
    var topo = doc.bloco(18);
    doc.retangulo(40, topo, 762, 16, '#f1f5f9');
    doc.texto(46, topo + 3, 'Avaliação', { tamanho: 8.5, negrito: true, cor: '#475569' });
    doc.texto(560, topo + 3, 'Peso', { tamanho: 8.5, negrito: true, cor: '#475569', alinhamento: 'direita' });
    doc.texto(760, topo + 3, 'Nota', { tamanho: 8.5, negrito: true, cor: '#475569', alinhamento: 'direita' });
    doc.regua(40, 802, doc.y, { cor: '#94a3b8', largura: 0.8 });
  }

  function garantirEspaco(doc, altura, cabecalho) {
    if (doc.y + altura > doc.altura - doc.margem) {
      doc.novaPagina();
      cabecalho(true);
    }
  }

  function formatarPercentual(valor) {
    var numero = Number(valor) || 0;
    return String(Math.round(numero * 10) / 10).replace('.', ',') + '%';
  }

  function slug(texto) {
    return String(texto || 'aluno')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'aluno';
  }

  function naTela(container) {
    try {
      return !!(container && document.body.contains(container) && Estado.rota.view === 'avaliacoes-aluno');
    } catch (e) {
      return false;
    }
  }

  return { render: render };
})();
