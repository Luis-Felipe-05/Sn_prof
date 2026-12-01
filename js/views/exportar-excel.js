/**
 * Tela "Exportar Excel": seleciona uma turma e exporta o boletim completo
 * (todos os bimestres, avaliações, médias finais e situações) em .xlsx.
 * Somente leitura: não altera nada no banco de dados.
 */
var ExportarExcelView = (function () {
  var LIMITE_REQUISICOES = 4;
  var selecao = { turmaId: '' };

  var MAPA_SITUACAO = {
    aprovado: 'Aprovado',
    reprovado: 'Reprovado',
    aprovado_conselho: 'Aprovado pelo conselho',
    reprovado_conselho: 'Reprovado pelo conselho',
    reprovado_frequencia: 'Reprovado por frequência',
    reprovado_nota: 'Reprovado por nota'
  };

  function render(container) {
    var turmas = Estado.turmas || [];
    if (
      !selecao.turmaId ||
      !turmas.some(function (t) { return t.id === selecao.turmaId; })
    ) {
      selecao.turmaId = turmas.length ? turmas[0].id : '';
    }

    container._exDados = null;
    container.innerHTML = montar(turmas);
    ligar(container);

    if (selecao.turmaId) {
      carregarTurma(container, selecao.turmaId);
    }
  }

  function montar(turmas) {
    return (
      '<div class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Exportar para Excel</h1>' +
          '<p class="page-subtitle">' +
            'Selecione a turma para exportar o boletim com as notas de todos os bimestres, avaliações e média final.' +
          '</p>' +
        '</div>' +
        '<div class="page-actions no-print">' +
          '<button type="button" class="btn btn-primary" data-exportar-excel disabled>' +
            Ui.icone('download') + 'Exportar Excel (.xlsx)' +
          '</button>' +
        '</div>' +
      '</div>' +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-body tight">' +
          '<div class="toolbar">' +
            campoTurma(turmas) +
            '<div class="spacer"></div>' +
            '<button type="button" class="btn btn-secondary btn-sm" data-atualizar-ex' +
              (turmas.length ? '' : ' disabled') + '>' +
              Ui.icone('refresh') + 'Atualizar' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>' +
      '<div id="ex-conteudo">' +
        (turmas.length
          ? Ui.carregando('Carregando boletim e avaliações da turma...')
          : Ui.vazio({
              icone: 'folder',
              titulo: 'Nenhuma turma cadastrada',
              texto: 'Cadastre uma turma primeiro para exportar o boletim para o Excel.'
            })) +
      '</div>'
    );
  }

  function campoTurma(turmas) {
    var opcoes = turmas.map(function (turma) {
      return (
        '<option value="' + Ui.escaparHtml(turma.id) + '"' +
          (turma.id === selecao.turmaId ? ' selected' : '') + '>' +
          Ui.escaparHtml(turma.nome) + ' — ' + turma.ano +
        '</option>'
      );
    }).join('');

    return (
      '<div class="field" style="min-width:260px; flex:1 1 320px">' +
        '<label class="label" for="ex-turma">Turma</label>' +
        '<select class="select" id="ex-turma"' + (turmas.length ? '' : ' disabled') + '>' +
          (opcoes || '<option value="">Nenhuma turma cadastrada</option>') +
        '</select>' +
      '</div>'
    );
  }

  function ligar(container) {
    var turmaSel = container.querySelector('#ex-turma');
    var btnAtualizar = container.querySelector('[data-atualizar-ex]');
    var btnExportar = container.querySelector('[data-exportar-excel]');

    if (turmaSel) {
      turmaSel.addEventListener('change', function () {
        selecao.turmaId = turmaSel.value;
        container._exDados = null;
        carregarTurma(container, selecao.turmaId);
      });
    }

    if (btnAtualizar) {
      btnAtualizar.addEventListener('click', function () {
        if (!selecao.turmaId) return;
        container._exDados = null;
        carregarTurma(container, selecao.turmaId);
      });
    }

    if (btnExportar) {
      btnExportar.addEventListener('click', function () {
        exportar(container);
      });
    }
  }

  async function carregarTurma(container, turmaId) {
    var conteudo = container.querySelector('#ex-conteudo');
    var btnExportar = container.querySelector('[data-exportar-excel]');

    if (!turmaId) {
      if (btnExportar) btnExportar.disabled = true;
      if (conteudo) {
        conteudo.innerHTML = Ui.vazio({
          icone: 'folder',
          titulo: 'Selecione uma turma',
          texto: 'Escolha uma turma acima para exportar o boletim e as avaliações para Excel.'
        });
      }
      return;
    }

    if (btnExportar) btnExportar.disabled = true;
    if (conteudo) conteudo.innerHTML = Ui.carregando('Carregando boletim e avaliações da turma...');

    try {
      var dados = await obterDadosTurma(turmaId);
      if (!naTela(container) || selecao.turmaId !== turmaId) return;

      container._exDados = dados;
      if (conteudo) conteudo.innerHTML = renderPreview(dados);
      if (btnExportar) btnExportar.disabled = !dados.alunos.length;

      var btnExportarInline = conteudo && conteudo.querySelector('[data-exportar-excel-inline]');
      if (btnExportarInline) {
        btnExportarInline.addEventListener('click', function () {
          exportar(container);
        });
      }
    } catch (erro) {
      if (!naTela(container) || selecao.turmaId !== turmaId) return;
      if (btnExportar) btnExportar.disabled = true;
      if (conteudo) {
        conteudo.innerHTML = Ui.alerta(
          Ui.escaparHtml(erro.message || 'Não foi possível carregar os dados da turma.'),
          'erro'
        );
      }
    }
  }

  async function executarEmLote(tarefas, limite) {
    var resultados = new Array(tarefas.length);
    var proximo = 0;

    async function trabalhador() {
      while (proximo < tarefas.length) {
        var indice = proximo;
        proximo += 1;
        resultados[indice] = await tarefas[indice]();
      }
    }

    var qtd = Math.min(limite || LIMITE_REQUISICOES, Math.max(1, tarefas.length));
    var fila = [];
    for (var i = 0; i < qtd; i += 1) {
      fila.push(trabalhador());
    }
    await Promise.all(fila);
    return resultados;
  }

  async function obterDadosTurma(turmaId) {
    var base = await Promise.all([
      Api.obterTurma(turmaId),
      Api.listarAlunos(turmaId),
      Api.obterResumo(turmaId)
    ]);

    var turma = base[0];
    var listaAlunos = base[1] || [];
    var resumo = base[2] || {};
    var materias = (resumo.materias && resumo.materias.length)
      ? resumo.materias
      : ((turma && turma.materias) || []);

    var tarefas = [];
    materias.forEach(function (materia) {
      tarefas.push(function () {
        return Api.obterBoletim(turmaId, materia.id)
          .then(function (boletim) {
            return { tipo: 'boletim', materiaId: materia.id, dados: boletim };
          })
          .catch(function () {
            return { tipo: 'boletim', materiaId: materia.id, dados: null };
          });
      });

      [1, 2, 3, 4].forEach(function (bimestre) {
        tarefas.push(function () {
          return Api.obterGrade(turmaId, materia.id, bimestre)
            .then(function (grade) {
              return { tipo: 'grade', materiaId: materia.id, bimestre: bimestre, dados: grade };
            })
            .catch(function () {
              return { tipo: 'grade', materiaId: materia.id, bimestre: bimestre, dados: null };
            });
        });
      });
    });

    var respostas = tarefas.length ? await executarEmLote(tarefas, LIMITE_REQUISICOES) : [];
    var boletins = {};
    var grades = {};

    respostas.forEach(function (item) {
      if (item.tipo === 'boletim') {
        boletins[item.materiaId] = item.dados;
      } else {
        if (!grades[item.materiaId]) grades[item.materiaId] = {};
        grades[item.materiaId][item.bimestre] = item.dados;
      }
    });

    return consolidar({
      turma: turma || resumo.turma || { id: turmaId, nome: '', ano: '' },
      listaAlunos: listaAlunos,
      resumo: resumo,
      materias: materias,
      boletins: boletins,
      grades: grades
    });
  }

  function consolidar(bruto) {
    var turma = bruto.turma;
    var materias = bruto.materias || [];
    var alunosCadastroPorId = {};
    (bruto.listaAlunos || []).forEach(function (a) {
      alunosCadastroPorId[a.id] = a;
    });

    var resumoPorId = {};
    ((bruto.resumo && bruto.resumo.alunos) || []).forEach(function (a) {
      resumoPorId[a.id] = a;
    });

    var boletimAlunoPorMateria = {};
    var avaliacoesPorMateria = {};
    materias.forEach(function (materia) {
      boletimAlunoPorMateria[materia.id] = {};
      avaliacoesPorMateria[materia.id] = { 1: [], 2: [], 3: [], 4: [] };

      var boletim = bruto.boletins[materia.id];
      if (boletim && Array.isArray(boletim.alunos)) {
        boletim.alunos.forEach(function (a) {
          boletimAlunoPorMateria[materia.id][a.id] = a;
        });
      }

      [1, 2, 3, 4].forEach(function (b) {
        var grade = bruto.grades[materia.id] ? bruto.grades[materia.id][b] : null;
        if (grade && Array.isArray(grade.avaliacoes) && grade.avaliacoes.length) {
          avaliacoesPorMateria[materia.id][b] = grade.avaliacoes;
        } else if (boletim && boletim.avaliacoesPorBimestre && Array.isArray(boletim.avaliacoesPorBimestre[b])) {
          avaliacoesPorMateria[materia.id][b] = boletim.avaliacoesPorBimestre[b];
        }
      });
    });

    var baseAlunos = (bruto.listaAlunos && bruto.listaAlunos.length)
      ? bruto.listaAlunos
      : ((bruto.resumo && bruto.resumo.alunos) || []);

    var alunos = baseAlunos.map(function (alunoBase, indice) {
      var id = alunoBase.id;
      var cadastro = alunosCadastroPorId[id] || alunoBase;
      var resumoAluno = resumoPorId[id] || {};
      var materiasAluno = {};
      var totalAvaliacoes = 0;
      var avaliacoesLancadas = 0;

      materias.forEach(function (materia) {
        var matResumo = (resumoAluno.materias && resumoAluno.materias[materia.id]) || {};
        var matBoletim = (boletimAlunoPorMateria[materia.id] && boletimAlunoPorMateria[materia.id][id]) || {};
        var bimsResumo = matResumo.bimestres || matBoletim.bimestres || {};
        var situacao = matBoletim.situacao || '';

        var bimestres = {};
        [1, 2, 3, 4].forEach(function (b) {
          var calc = bimsResumo[b] || (matBoletim.bimestres && matBoletim.bimestres[b]) || null;
          var grade = bruto.grades[materia.id] ? bruto.grades[materia.id][b] : null;
          var avs = avaliacoesPorMateria[materia.id][b] || [];
          var notas = (grade && grade.notas) || {};

          var notasPorAvaliacao = {};
          var itensAvaliacoes = avs.map(function (av) {
            totalAvaliacoes += 1;
            var chave = id + ':' + av.id;
            var temNota = Object.prototype.hasOwnProperty.call(notas, chave) &&
              notas[chave] !== null &&
              notas[chave] !== undefined &&
              notas[chave] !== '' &&
              isFinite(Number(notas[chave]));
            var valorNota = temNota ? arredondar(Number(notas[chave])) : null;
            if (temNota) avaliacoesLancadas += 1;
            notasPorAvaliacao[av.id] = valorNota;
            return {
              id: av.id,
              nome: av.nome,
              peso: Number(av.peso) || 0,
              nota: valorNota,
              lancada: temNota
            };
          });

          var valorBim = valorBimestre(calc);
          bimestres[b] = {
            valor: valorBim !== null ? arredondar(valorBim) : null,
            manual: !!(calc && calc.manual),
            completo: !!(calc && calc.completo),
            avaliacoes: itensAvaliacoes,
            notasPorAvaliacao: notasPorAvaliacao
          };
        });

        var mf = mediaFinalExibida(matResumo, matBoletim);
        materiasAluno[materia.id] = {
          materia: materia,
          bimestres: bimestres,
          mediaFinal: mf !== null ? arredondar(mf) : null,
          mediaFinalManual: !!(matResumo.mediaFinalManual || matBoletim.mediaFinalManual),
          completo: !!(matResumo.completo || matBoletim.finalCompleto),
          situacao: situacao,
          situacaoRotulo: rotuloSituacao(situacao)
        };
      });

      var mediaGeral = mediaGeralExibida(resumoAluno);
      return {
        ordem: indice + 1,
        id: id,
        nome: cadastro.nome || resumoAluno.nome || '',
        mediaGeral: mediaGeral !== null ? arredondar(mediaGeral) : null,
        completo: !!resumoAluno.completo,
        totalAvaliacoes: totalAvaliacoes,
        avaliacoesLancadas: avaliacoesLancadas,
        materias: materiasAluno
      };
    });

    var totalAvaliacoesTurma = 0;
    materias.forEach(function (materia) {
      [1, 2, 3, 4].forEach(function (b) {
        totalAvaliacoesTurma += (avaliacoesPorMateria[materia.id][b] || []).length;
      });
    });

    return {
      turma: turma,
      materias: materias,
      avaliacoesPorMateria: avaliacoesPorMateria,
      alunos: alunos,
      resumo: bruto.resumo,
      totalAvaliacoesTurma: totalAvaliacoesTurma,
      mediaGeralTurma: bruto.resumo && bruto.resumo.mediaGeralTurma !== undefined
        ? bruto.resumo.mediaGeralTurma
        : null
    };
  }

  /* ------------------------------------------------------------------ */
  /* Preview na tela                                                    */
  /* ------------------------------------------------------------------ */

  function renderPreview(dados) {
    var turma = dados.turma;
    var alunos = dados.alunos;

    var cards =
      '<div class="summary-cards">' +
        stat('Turma', Ui.escaparHtml(turma.nome || '—')) +
        stat('Alunos', String(alunos.length)) +
        stat('Matérias', String(dados.materias.length)) +
        stat('Avaliações cadastradas', String(dados.totalAvaliacoesTurma)) +
        stat('Média geral da turma', Ui.formatarNota(dados.mediaGeralTurma)) +
      '</div>';

    if (!alunos.length) {
      return (
        cards +
        Ui.vazio({
          icone: 'users',
          titulo: 'Nenhum aluno nesta turma',
          texto: 'Cadastre alunos na turma para gerar o arquivo Excel.'
        })
      );
    }

    var chipsAbas = ['<span class="chip">Boletim Geral</span>'];
    dados.materias.forEach(function (materia) {
      chipsAbas.push('<span class="chip materia">' + Ui.escaparHtml(materia.nome) + '</span>');
    });
    chipsAbas.push('<span class="chip">Todas as Avaliações</span>');

    var linhasPreview = alunos.map(function (aluno) {
      return (
        '<tr>' +
          '<td class="center">' + aluno.ordem + '</td>' +
          '<td><span class="student-name">' + Ui.escaparHtml(aluno.nome) + '</span></td>' +
          '<td class="center">' + Ui.formatarNota(aluno.mediaGeral) + '</td>' +
          '<td class="center">' + aluno.avaliacoesLancadas + ' / ' + aluno.totalAvaliacoes + '</td>' +
          '<td class="center">' +
            Ui.badge(
              aluno.completo ? 'Completo' : 'Parcial',
              aluno.completo ? 'badge-success' : 'badge-muted'
            ) +
          '</td>' +
        '</tr>'
      );
    }).join('');

    return (
      cards +
      '<div class="card" style="margin-bottom:16px">' +
        '<div class="card-header">' +
          '<div>' +
            '<div class="card-title">Abas incluídas no Excel (.xlsx)</div>' +
            '<div class="card-subtitle">' +
              'Boletim geral (1º, 2º, 3º e 4º bimestres + média final), uma aba por matéria com todas as notas de avaliações e média final, e a lista completa de avaliações.' +
            '</div>' +
          '</div>' +
          '<button type="button" class="btn btn-primary btn-sm no-print" data-exportar-excel-inline>' +
            Ui.icone('download') + 'Baixar Excel (.xlsx)' +
          '</button>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="chips">' + chipsAbas.join('') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div class="card-title">Prévia dos alunos (' + alunos.length + ')</div>' +
            '<div class="card-subtitle">Confira abaixo os alunos que serão exportados (somente leitura)</div>' +
          '</div>' +
        '</div>' +
        '<div class="table-wrap">' +
          '<table class="table">' +
            '<thead><tr>' +
              '<th class="center">Nº</th>' +
              '<th>Aluno</th>' +
              '<th class="center">Média geral</th>' +
              '<th class="center">Avaliações lançadas</th>' +
              '<th class="center">Boletim</th>' +
            '</tr></thead>' +
            '<tbody>' + linhasPreview + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>'
    );
  }

  function stat(rotulo, valor) {
    return (
      '<div class="stat">' +
        '<div class="stat-label">' + Ui.escaparHtml(rotulo) + '</div>' +
        '<div class="stat-value">' + valor + '</div>' +
      '</div>'
    );
  }

  /* ------------------------------------------------------------------ */
  /* Geração do Excel (.xlsx)                                           */
  /* ------------------------------------------------------------------ */

  function exportar(container) {
    var dados = container._exDados;
    if (!dados || !dados.alunos || !dados.alunos.length) {
      Ui.toast('Não há alunos nesta turma para exportar.', 'aviso');
      return;
    }

    try {
      var abas = [montarAbaBoletimGeral(dados)];
      dados.materias.forEach(function (materia) {
        abas.push(montarAbaBoletimMateria(dados, materia));
      });
      abas.push(montarAbaTodasAvaliacoes(dados));

      var nomeTurma = slug(dados.turma.nome || 'turma');
      var anoTurma = dados.turma.ano ? '-' + dados.turma.ano : '';
      var nomeArquivo = 'boletim-' + nomeTurma + anoTurma + '.xlsx';

      Xlsx.baixar(nomeArquivo, abas);
      Ui.toast('Boletim exportado para Excel com sucesso.', 'sucesso');
    } catch (erro) {
      Ui.toast(erro.message || 'Não foi possível gerar o arquivo Excel.', 'erro');
    }
  }

  /**
   * Aba 1: Boletim Geral da turma com as notas dos 4 bimestres,
   * média final e situação de cada matéria + média geral do aluno.
   */
  function montarAbaBoletimGeral(dados) {
    var materias = dados.materias;
    var cabecalho = ['Nº', 'Aluno'];
    var larguras = [6, 32];
    var colunasNumericas = [];

    materias.forEach(function (materia) {
      [1, 2, 3, 4].forEach(function (b) {
        colunasNumericas.push(cabecalho.length);
        cabecalho.push(materia.nome + ' - ' + b + 'º Bim.');
        larguras.push(16);
      });
      colunasNumericas.push(cabecalho.length);
      cabecalho.push(materia.nome + ' - Média Final');
      larguras.push(19);
      cabecalho.push(materia.nome + ' - Situação');
      larguras.push(22);
    });

    colunasNumericas.push(cabecalho.length);
    cabecalho.push('Média Geral');
    larguras.push(13);
    cabecalho.push('Status Boletim');
    larguras.push(16);

    var linhas = [cabecalho];
    dados.alunos.forEach(function (aluno) {
      var linha = [aluno.ordem, aluno.nome];
      materias.forEach(function (materia) {
        var mat = aluno.materias[materia.id] || {};
        var bims = mat.bimestres || {};
        [1, 2, 3, 4].forEach(function (b) {
          linha.push(celulaNum(bims[b] && bims[b].valor));
        });
        linha.push(celulaNum(mat.mediaFinal));
        linha.push(mat.situacaoRotulo || 'Sem situação');
      });
      linha.push(celulaNum(aluno.mediaGeral));
      linha.push(aluno.completo ? 'Completo' : 'Parcial');
      linhas.push(linha);
    });

    linhas.push(linhaMediaTurma(cabecalho.length, colunasNumericas, linhas));

    return {
      nome: 'Boletim Geral',
      linhas: linhas,
      larguras: larguras
    };
  }

  /**
   * Aba por matéria: Boletim completo da matéria incluindo TODAS as
   * avaliações de cada bimestre, a média de cada um dos 4 bimestres,
   * a média final e a situação final de cada aluno.
   */
  function montarAbaBoletimMateria(dados, materia) {
    var avsPorBim = (dados.avaliacoesPorMateria && dados.avaliacoesPorMateria[materia.id]) || {};
    var cabecalho = ['Nº', 'Aluno'];
    var larguras = [6, 32];
    var colunasNumericas = [];
    var mapaColunas = [];

    [1, 2, 3, 4].forEach(function (b) {
      var avs = avsPorBim[b] || [];
      avs.forEach(function (av) {
        colunasNumericas.push(cabecalho.length);
        cabecalho.push(b + 'º Bim - ' + av.nome + ' (' + formatarPeso(av.peso) + ')');
        larguras.push(22);
        mapaColunas.push({ tipo: 'avaliacao', bimestre: b, avaliacaoId: av.id });
      });
      colunasNumericas.push(cabecalho.length);
      cabecalho.push(b + 'º Bim - Média');
      larguras.push(15);
      mapaColunas.push({ tipo: 'mediaBim', bimestre: b });
    });

    colunasNumericas.push(cabecalho.length);
    cabecalho.push('Média Final');
    larguras.push(14);
    cabecalho.push('Situação Final');
    larguras.push(22);

    var linhas = [cabecalho];
    dados.alunos.forEach(function (aluno) {
      var mat = aluno.materias[materia.id] || {};
      var bims = mat.bimestres || {};
      var linha = [aluno.ordem, aluno.nome];

      mapaColunas.forEach(function (col) {
        var infoBim = bims[col.bimestre] || {};
        if (col.tipo === 'avaliacao') {
          var nota = infoBim.notasPorAvaliacao ? infoBim.notasPorAvaliacao[col.avaliacaoId] : null;
          linha.push(celulaNum(nota));
        } else {
          linha.push(celulaNum(infoBim.valor));
        }
      });

      linha.push(celulaNum(mat.mediaFinal));
      linha.push(mat.situacaoRotulo || 'Sem situação');
      linhas.push(linha);
    });

    linhas.push(linhaMediaTurma(cabecalho.length, colunasNumericas, linhas));

    return {
      nome: materia.nome,
      linhas: linhas,
      larguras: larguras
    };
  }

  /**
   * Aba consolidada: todas as avaliações e médias dos 4 bimestres
   * de todas as matérias em formato tabular único.
   */
  function montarAbaTodasAvaliacoes(dados) {
    var linhas = [[
      'Nº',
      'Aluno',
      'Matéria',
      'Bimestre',
      'Avaliação',
      'Peso (%)',
      'Nota',
      'Média do Bimestre',
      '1º Bimestre',
      '2º Bimestre',
      '3º Bimestre',
      '4º Bimestre',
      'Média Final',
      'Situação Final'
    ]];

    dados.alunos.forEach(function (aluno) {
      dados.materias.forEach(function (materia) {
        var mat = aluno.materias[materia.id] || {};
        var bims = mat.bimestres || {};
        var b1 = celulaNum(bims[1] && bims[1].valor);
        var b2 = celulaNum(bims[2] && bims[2].valor);
        var b3 = celulaNum(bims[3] && bims[3].valor);
        var b4 = celulaNum(bims[4] && bims[4].valor);
        var mf = celulaNum(mat.mediaFinal);
        var sit = mat.situacaoRotulo || 'Sem situação';
        var teveAvaliacao = false;

        [1, 2, 3, 4].forEach(function (b) {
          var infoBim = bims[b] || {};
          var avs = infoBim.avaliacoes || [];
          avs.forEach(function (av) {
            teveAvaliacao = true;
            linhas.push([
              aluno.ordem,
              aluno.nome,
              materia.nome,
              b + 'º Bimestre',
              av.nome,
              celulaNum(av.peso),
              celulaNum(av.nota),
              celulaNum(infoBim.valor),
              b1,
              b2,
              b3,
              b4,
              mf,
              sit
            ]);
          });
        });

        if (!teveAvaliacao) {
          linhas.push([
            aluno.ordem,
            aluno.nome,
            materia.nome,
            '—',
            'Sem avaliações cadastradas',
            '',
            '',
            '',
            b1,
            b2,
            b3,
            b4,
            mf,
            sit
          ]);
        }
      });
    });

    if (linhas.length === 1) {
      linhas.push(['', 'Nenhuma matéria ou avaliação cadastrada nesta turma.', '', '', '', '', '', '', '', '', '', '', '', '']);
    }

    return {
      nome: 'Todas as Avaliações',
      linhas: linhas,
      larguras: [6, 30, 20, 14, 28, 11, 10, 17, 13, 13, 13, 13, 13, 22]
    };
  }

  function linhaMediaTurma(totalColunas, colunasNumericas, linhasDados) {
    var linha = new Array(totalColunas);
    for (var i = 0; i < totalColunas; i += 1) {
      linha[i] = '';
    }
    linha[1] = 'Média da turma';

    var ehNumerica = {};
    colunasNumericas.forEach(function (idx) {
      ehNumerica[idx] = true;
    });

    for (var col = 0; col < totalColunas; col += 1) {
      if (!ehNumerica[col]) continue;
      var soma = 0;
      var qtd = 0;
      for (var r = 1; r < linhasDados.length; r += 1) {
        var val = linhasDados[r][col];
        if (val !== '' && val !== null && val !== undefined && isFinite(Number(val))) {
          soma += Number(val);
          qtd += 1;
        }
      }
      linha[col] = qtd ? arredondar(soma / qtd) : '';
    }
    return linha;
  }

  /* ------------------------------------------------------------------ */
  /* Utilitários                                                        */
  /* ------------------------------------------------------------------ */

  function arredondar(valor) {
    return Math.round(Number(valor) * 100) / 100;
  }

  function celulaNum(valor) {
    if (valor === null || valor === undefined || valor === '') return '';
    var numero = Number(valor);
    return isFinite(numero) ? numero : '';
  }

  function formatarPeso(peso) {
    var numero = Number(peso) || 0;
    return String(Math.round(numero * 10) / 10).replace('.', ',') + '%';
  }

  function valorBimestre(calc) {
    if (!calc) return null;
    if (calc.manual && calc.media !== null && calc.media !== undefined && isFinite(Number(calc.media))) {
      return Number(calc.media);
    }
    if (calc.mediaComZeroExata !== null && calc.mediaComZeroExata !== undefined && isFinite(Number(calc.mediaComZeroExata))) {
      return Number(calc.mediaComZeroExata);
    }
    if (calc.mediaExata !== null && calc.mediaExata !== undefined && isFinite(Number(calc.mediaExata))) {
      var pesoTotal = Number(calc.pesoTotal) || 0;
      var pesoCoberto = Number(calc.pesoConsiderado) || 0;
      if (pesoTotal > 0) {
        return Number(calc.mediaExata) * Math.min(pesoCoberto, pesoTotal) / pesoTotal;
      }
      return Number(calc.mediaExata);
    }
    if (calc.media !== null && calc.media !== undefined && calc.media !== '' && isFinite(Number(calc.media))) {
      return Number(calc.media);
    }
    return null;
  }

  function mediaFinalExibida(matResumo, matBoletim) {
    var fonte = (matResumo && matResumo.mediaFinal !== undefined) ? matResumo : matBoletim;
    if (!fonte) return null;
    if (fonte.mediaFinalExata !== null && fonte.mediaFinalExata !== undefined && isFinite(Number(fonte.mediaFinalExata))) {
      return Number(fonte.mediaFinalExata);
    }
    if (fonte.mediaFinal !== null && fonte.mediaFinal !== undefined && fonte.mediaFinal !== '' && isFinite(Number(fonte.mediaFinal))) {
      return Number(fonte.mediaFinal);
    }
    return null;
  }

  function mediaGeralExibida(alunoResumo) {
    if (!alunoResumo) return null;
    if (alunoResumo.mediaGeralExata !== null && alunoResumo.mediaGeralExata !== undefined && isFinite(Number(alunoResumo.mediaGeralExata))) {
      return Number(alunoResumo.mediaGeralExata);
    }
    if (alunoResumo.mediaGeral !== null && alunoResumo.mediaGeral !== undefined && alunoResumo.mediaGeral !== '' && isFinite(Number(alunoResumo.mediaGeral))) {
      return Number(alunoResumo.mediaGeral);
    }
    return null;
  }

  function rotuloSituacao(valor) {
    return MAPA_SITUACAO[valor] || 'Sem situação';
  }

  function slug(texto) {
    return String(texto || 'turma')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'turma';
  }

  function naTela(container) {
    try {
      return !!(
        container &&
        document.body.contains(container) &&
        Estado.rota.view === 'exportar-excel'
      );
    } catch (e) {
      return false;
    }
  }

  return { render: render };
})();
