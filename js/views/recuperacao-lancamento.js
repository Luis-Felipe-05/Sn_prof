/**
 * Aba "Recuperação": cadastro de notas de recuperação por turma/disciplina.
 * Não altera notas dos bimestres. A opção "Trocar" apenas registra a decisão do usuário.
 */
var RecuperacaoLancamentoView = (function () {
  var ESTADO = { turmaId: null, materiaId: null, resumo: null, recuperacoes: null, chave: null };

  function arredondar(v) { return Math.round(Number(v) * 100) / 100; }

  function mediaDeBimestre(aluno, bimestre, materiaId) {
    var valores = [];
    var parcial = false;
    var materias = aluno.materias || {};
    var alvos = materiaId ? [materiaId] : Object.keys(materias);
    alvos.forEach(function (id) {
      var daMateria = materias[id];
      if (!daMateria) return;
      var calculo = (daMateria.bimestres || {})[bimestre];
      if (!calculo) return;
      var avaliacoes = Number(calculo.totalAvaliacoes) || 0;
      var lancadas = Number(calculo.lancamentos) || 0;
      var pesoTotal = Number(calculo.pesoTotal) || 0;
      var pesoCoberto = Number(calculo.pesoConsiderado) || 0;
      if (!(avaliacoes > 0) && !(pesoTotal > 0)) return;
      if (lancadas < avaliacoes || pesoCoberto < pesoTotal) parcial = true;
      var manual = Number(calculo.mediaExata);
      if (calculo.manual && isFinite(manual)) { valores.push(manual); return; }
      var pronta = calculo.mediaComZeroExata;
      if (pronta !== null && pronta !== undefined && isFinite(Number(pronta))) { valores.push(Number(pronta)); return; }
      var exata = Number(calculo.mediaExata);
      if (!isFinite(exata)) exata = 0;
      if (pesoTotal > 0) exata = exata * Math.min(pesoCoberto, pesoTotal) / pesoTotal;
      valores.push(exata);
    });
    if (!valores.length) return { valor: null, exato: null, parcial: parcial };
    var media = valores.reduce(function (s, n) { return s + n; }, 0) / valores.length;
    return { valor: arredondar(media), exato: media, parcial: parcial };
  }

  function nota(v) {
    if (v === null || v === undefined || !isFinite(Number(v))) return '-';
    return Number(v).toFixed(1).replace('.', ',');
  }

  function celulaSimples(calc) {
    if (!calc || calc.valor === null || calc.valor === undefined) return '<span class="media-cell vazia">-</span>';
    return '<span class="media-cell">' + nota(calc.valor) + '</span>' + (calc.parcial ? '<span class="media-sub">parcial</span>' : '');
  }

  function menorDoPar(a, b, rotA, rotB) {
    var nA = (a && a.exato !== null && a.exato !== undefined) ? Number(a.exato) : null;
    var nB = (b && b.exato !== null && b.exato !== undefined) ? Number(b.exato) : null;
    if (nA === null && nB === null) return { rotulo: '-', valor: null, tem: false };
    if (nA === null) return { rotulo: rotB, valor: nB, tem: true };
    if (nB === null) return { rotulo: rotA, valor: nA, tem: true };
    if (nA <= nB) return { rotulo: rotA, valor: nA, tem: true };
    return { rotulo: rotB, valor: nB, tem: true };
  }

  function turmasFiltradas() {
    var anos = Estado.anosDisponiveis();
    if (Estado.filtroAno !== 'todos' && anos.indexOf(Number(Estado.filtroAno)) === -1) Estado.filtroAno = 'todos';
    return Estado.turmas.filter(function (turma) {
      return Estado.filtroAno === 'todos' || turma.ano === Number(Estado.filtroAno);
    });
  }

  function naRota(container) {
    if (!Estado.rota || Estado.rota.view !== 'recuperacao-lancamento') return false;
    try { return document.getElementById('conteudo').contains(container); } catch (e) { return false; }
  }

  function nomeTurma(t) { return String(t.nome || '') + ' (' + t.ano + ')'; }

  function chipsAno(container) {
    var anos = Estado.anosDisponiveis();
    if (anos.length < 2) return '';
    return (
      '<div class="filter-chips no-print">' +
        '<button type="button" class="chip-button ' + (Estado.filtroAno === 'todos' ? 'ativo' : '') + '" data-rec-ano="todos">Todos os anos</button>' +
        anos.map(function (ano) {
          return '<button type="button" class="chip-button ' + (Number(Estado.filtroAno) === ano ? 'ativo' : '') + '" data-rec-ano="' + ano + '">' + ano + '</button>';
        }).join('') +
      '</div>'
    );
  }

  function cabecalho() {
    return (
      '<div class="page-header">' +
        '<div>' +
          '<h1 class="page-title">Recuperação</h1>' +
          '<p class="page-subtitle">Cadastre as notas de recuperação por turma, aluno e disciplina. A opção "Trocar" registra sua decisão, mas <strong>nenhuma nota de bimestre é alterada</strong>.</p>' +
        '</div>' +
        '<div class="page-actions no-print">' +
          '<button type="button" class="btn btn-secondary" data-rec-atualizar>' + Ui.icone('refresh') + 'Atualizar</button>' +
        '</div>' +
      '</div>'
    );
  }

  function render(container) { carregar(container, false); }

  function carregar(container, forcar) {
    var turmas = turmasFiltradas();
    if (!turmas.length) {
      container.innerHTML = cabecalho() + chipsAno() + Ui.vazio({ icone: 'book', titulo: 'Nenhuma turma cadastrada', texto: 'Cadastre uma turma para lançar as notas de recuperação.' });
      ligarAno(container);
      ligarAtualizar(container);
      return;
    }

    var turma = Estado.turmaPorId(ESTADO.turmaId);
    if (!turma || !turmas.some(function (t) { return t.id === turma.id; })) turma = turmas[0];
    ESTADO.turmaId = turma.id;
    var materia = Estado.materiaDaTurma(turma.id, ESTADO.materiaId);
    if (!materia) materia = (turma.materias || [])[0] || null;
    ESTADO.materiaId = materia ? materia.id : null;

    var chave = String(turma.id) + '|' + String(ESTADO.materiaId || '');
    if (!forcar && ESTADO.chave === chave && ESTADO.resumo) {
      pintar(container, turmas);
      return;
    }

    container.innerHTML = cabecalho() + '<div class="card"><div class="card-body">' + Ui.carregando('Carregando turma e recuperação...') + '</div></div>';
    ligarAtualizar(container);

    var pResumo = Api.obterResumo(turma.id);
    var pRec = ESTADO.materiaId ? Api.obterRecuperacoes(turma.id, ESTADO.materiaId) : Promise.resolve({ recuperacoes: {} });
    Promise.all([pResumo, pRec]).then(function (res) {
      if (!naRota(container)) return;
      ESTADO.resumo = res[0];
      ESTADO.recuperacoes = (res[1] && res[1].recuperacoes) || {};
      ESTADO.chave = chave;
      pintar(container, turmas);
    }).catch(function (erro) {
      if (!naRota(container)) return;
      container.innerHTML = cabecalho() + Ui.alerta(Ui.escaparHtml(erro.message || 'Não foi possível carregar os dados.'), 'erro');
      ligarAtualizar(container);
    });
  }

  function ligarAno(container) {
    Ui.qsa('[data-rec-ano]', container).forEach(function (btn) {
      btn.addEventListener('click', function () {
        Estado.filtroAno = btn.getAttribute('data-rec-ano');
        carregar(container, false);
      });
    });
  }
  function ligarAtualizar(container) {
    var b = container.querySelector('[data-rec-atualizar]');
    if (b) b.addEventListener('click', function () { ESTADO.chave = null; carregar(container, true); });
  }

  function pintar(container, turmas) {
    var turma = Estado.turmaPorId(ESTADO.turmaId);
    if (!turma) { carregar(container, true); return; }
    var materia = Estado.materiaDaTurma(turma.id, ESTADO.materiaId);
    var resumo = ESTADO.resumo;
    var recuperacoes = ESTADO.recuperacoes || {};

    container.innerHTML =
      cabecalho() +
      chipsAno() +
      '<div class="card">' +
        '<div class="card-header">' +
          '<div>' +
            '<div class="card-title">Lançamento de recuperação</div>' +
            '<div class="card-subtitle">Selecione a turma e a disciplina. As notas dos bimestres são mostradas apenas para comparação.</div>' +
          '</div>' +
        '</div>' +
        '<div class="card-body">' +
          '<div class="rec-toolbar">' +
            '<div class="field">' +
              '<label class="label" for="rec-turma">Turma</label>' +
              '<select class="select" id="rec-turma">' +
                turmas.map(function (t) {
                  return '<option value="' + Ui.escaparHtml(t.id) + '"' + (t.id === turma.id ? ' selected' : '') + '>' + Ui.escaparHtml(nomeTurma(t)) + '</option>';
                }).join('') +
              '</select>' +
            '</div>' +
            '<div class="field">' +
              '<label class="label" for="rec-materia">Disciplina</label>' +
              '<select class="select" id="rec-materia"' + ((turma.materias || []).length ? '' : ' disabled') + '>' +
                ((turma.materias || []).length
                  ? (turma.materias || []).map(function (m) {
                      return '<option value="' + Ui.escaparHtml(m.id) + '"' + (materia && m.id === materia.id ? ' selected' : '') + '>' + Ui.escaparHtml(m.nome) + '</option>';
                    }).join('')
                  : '<option value="">Sem disciplinas</option>') +
              '</select>' +
            '</div>' +
          '</div>' +
          (!materia
            ? Ui.alerta('Esta turma não tem disciplinas cadastradas. Cadastre as matérias da turma primeiro.', 'info')
            : tabela(resumo, materia, recuperacoes)) +
          '<div class="rec-legenda">' +
            '<strong>Comparação:</strong> "Menor (1º/2º)" indica qual nota do 1º semestre é a menor e seria a candidata a ser substituída pela <strong>Rec. 1º sem.</strong>. ' +
            '"Menor (3º/4º)" indica a menor do 2º semestre, candidata à <strong>Rec. 2º sem.</strong>. ' +
            'Marcar <strong>"Trocar"</strong> apenas registra sua escolha — <strong>o sistema não altera nenhuma nota de bimestre</strong>.' +
          '</div>' +
        '</div>' +
      '</div>';

    ligarAno(container);
    ligarAtualizar(container);

    var selTurma = container.querySelector('#rec-turma');
    if (selTurma) selTurma.addEventListener('change', function () {
      ESTADO.turmaId = selTurma.value; ESTADO.materiaId = null; ESTADO.chave = null; carregar(container, false);
    });
    var selMateria = container.querySelector('#rec-materia');
    if (selMateria) selMateria.addEventListener('change', function () {
      ESTADO.materiaId = selMateria.value; ESTADO.chave = null; carregar(container, false);
    });
    ligarSalvamento(container, turma, materia);
  }

  function tabela(resumo, materia, recuperacoes) {
    var alunos = (resumo && resumo.alunos) || [];
    if (!alunos.length) return Ui.alerta('Esta turma não tem alunos cadastrados.', 'info');
    return (
      '<div class="table-wrap"><table class="table">' +
        '<thead><tr>' +
          '<th>Aluno</th>' +
          '<th class="center">1º bim.</th>' +
          '<th class="center">2º bim.</th>' +
          '<th class="center">Menor (1º/2º)</th>' +
          '<th class="center">Rec. 1º sem.</th>' +
          '<th class="center">Nota bi 1º sem.</th>' +
          '<th class="center">Trocar?</th>' +
          '<th class="center">3º bim.</th>' +
          '<th class="center">4º bim.</th>' +
          '<th class="center">Menor (3º/4º)</th>' +
          '<th class="center">Rec. 2º sem.</th>' +
          '<th class="center">Nota bi 2º sem.</th>' +
          '<th class="center">Trocar?</th>' +
        '</tr></thead><tbody>' +
        alunos.map(function (aluno) { return linha(aluno, materia, recuperacoes[aluno.id] || {}); }).join('') +
      '</tbody></table></div>'
    );
  }

  function linha(aluno, materia, rec) {
    var b1 = mediaDeBimestre(aluno, 1, materia.id);
    var b2 = mediaDeBimestre(aluno, 2, materia.id);
    var b3 = mediaDeBimestre(aluno, 3, materia.id);
    var b4 = mediaDeBimestre(aluno, 4, materia.id);
    var menor1 = menorDoPar(b1, b2, '1º bim.', '2º bim.');
    var menor2 = menorDoPar(b3, b4, '3º bim.', '4º bim.');
    var rec1 = (rec.rec1 === null || rec.rec1 === undefined) ? '' : String(rec.rec1).replace('.', ',');
    var rec2 = (rec.rec2 === null || rec.rec2 === undefined) ? '' : String(rec.rec2).replace('.', ',');
    var notaBi1 = (rec.notaBi1 === null || rec.notaBi1 === undefined) ? '' : String(rec.notaBi1).replace('.', ',');
    var notaBi2 = (rec.notaBi2 === null || rec.notaBi2 === undefined) ? '' : String(rec.notaBi2).replace('.', ',');
    var troca1 = !!rec.trocar1;
    var troca2 = !!rec.trocar2;
    var swap1Bim = rec.swap1Bimestre || null;
    var swap2Bim = rec.swap2Bimestre || null;

    function indica(menor, aplicadoBim) {
      if (aplicadoBim) {
        return '<span class="rec-indica menor"><strong>Trocado no ' + Ui.escaparHtml(String(aplicadoBim) + 'º bim.') + '</strong></span>';
      }
      if (!menor.tem) return '<span class="rec-indica ok">-</span>';
      return '<span class="rec-indica menor">' + Ui.escaparHtml(menor.rotulo) + '<br><span class="muted">(' + nota(menor.valor) + ')</span></span>';
    }

    function acaoTroca(campo, alunoId, marcado, aplicadoBim) {
      return (
        '<div class="rec-acao">' +
          '<label class="rec-trocar"><input type="checkbox" data-rec-campo="' + campo + '" data-aluno="' + Ui.escaparHtml(alunoId) + '"' + (marcado ? ' checked' : '') + '> Trocar</label>' +
          (marcado && aplicadoBim
            ? '<button type="button" class="btn btn-secondary btn-sm rec-desfazer" data-rec-desfazer="' + campo + '" data-aluno="' + Ui.escaparHtml(alunoId) + '" title="Desfazer a troca e restaurar a nota original do bimestre">Desfazer</button>'
            : '') +
        '</div>'
      );
    }

    return (
      '<tr data-rec-aluno="' + Ui.escaparHtml(aluno.id) + '">' +
        '<td><span class="student-name">' + Ui.escaparHtml(aluno.nome) + '</span></td>' +
        '<td class="center">' + celulaSimples(b1) + '</td>' +
        '<td class="center">' + celulaSimples(b2) + '</td>' +
        '<td class="center">' + indica(menor1, swap1Bim) + '</td>' +
        '<td class="center"><input class="rec-input" data-rec-campo="rec1" data-aluno="' + Ui.escaparHtml(aluno.id) + '" inputmode="decimal" placeholder="0-10" value="' + Ui.escaparHtml(rec1) + '"></td>' +
        '<td class="center"><input class="rec-input" data-rec-campo="notaBi1" data-aluno="' + Ui.escaparHtml(aluno.id) + '" inputmode="decimal" placeholder="0-10" value="' + Ui.escaparHtml(notaBi1) + '"></td>' +
        '<td class="center">' + acaoTroca('trocar1', aluno.id, troca1, swap1Bim) + '</td>' +
        '<td class="center">' + celulaSimples(b3) + '</td>' +
        '<td class="center">' + celulaSimples(b4) + '</td>' +
        '<td class="center">' + indica(menor2, swap2Bim) + '</td>' +
        '<td class="center"><input class="rec-input" data-rec-campo="rec2" data-aluno="' + Ui.escaparHtml(aluno.id) + '" inputmode="decimal" placeholder="0-10" value="' + Ui.escaparHtml(rec2) + '"></td>' +
        '<td class="center"><input class="rec-input" data-rec-campo="notaBi2" data-aluno="' + Ui.escaparHtml(aluno.id) + '" inputmode="decimal" placeholder="0-10" value="' + Ui.escaparHtml(notaBi2) + '"></td>' +
        '<td class="center">' + acaoTroca('trocar2', aluno.id, troca2, swap2Bim) + '</td>' +
      '</tr>'
    );
  }

  function ligarSalvamento(container, turma, materia) {
    if (!materia) return;

    function valorCampo(alunoId, campo) {
      var sel = '[data-rec-campo="' + campo + '"][data-aluno="' + (window.CSS && CSS.escape ? CSS.escape(alunoId) : alunoId.replace(/"/g, '\\"')) + '"]';
      var el = container.querySelector(sel);
      if (!el) return campo.indexOf('trocar') === 0 ? false : '';
      if (el.type === 'checkbox') return !!el.checked;
      return el.value;
    }
    function marcar(input, estado) {
      if (!input) return;
      input.classList.remove('salvando', 'salvo', 'erro');
      if (estado) input.classList.add(estado);
    }
    function salvarAluno(alunoId, origem) {
      var payload = {
        alunoId: alunoId,
        materiaId: materia.id,
        rec1: valorCampo(alunoId, 'rec1'),
        notaBi1: valorCampo(alunoId, 'notaBi1'),
        trocar1: valorCampo(alunoId, 'trocar1'),
        rec2: valorCampo(alunoId, 'rec2'),
        notaBi2: valorCampo(alunoId, 'notaBi2'),
        trocar2: valorCampo(alunoId, 'trocar2')
      };
      if (origem) marcar(origem, 'salvando');
      return Api.salvarRecuperacao(payload).then(function (res) {
        ESTADO.recuperacoes[alunoId] = res;
        if (origem) { marcar(origem, 'salvo'); setTimeout(function () { marcar(origem, null); }, 1200); }
      }).catch(function (erro) {
        if (origem) marcar(origem, 'erro');
        Ui.toast(erro.message || 'Não foi possível salvar a recuperação.', 'erro');
      });
    }

    Ui.qsa('[data-rec-campo="rec1"], [data-rec-campo="rec2"], [data-rec-campo="notaBi1"], [data-rec-campo="notaBi2"]', container).forEach(function (input) {
      input.addEventListener('change', function () { salvarAluno(input.getAttribute('data-aluno'), input); });
      input.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); input.blur(); }
      });
    });
    Ui.qsa('[data-rec-campo="trocar1"], [data-rec-campo="trocar2"]', container).forEach(function (chk) {
      chk.addEventListener('change', function () {
        var campo = chk.getAttribute('data-rec-campo');
        var alunoId = chk.getAttribute('data-aluno');
        var marcou = !!chk.checked;
        var payload = {
          alunoId: alunoId,
          materiaId: materia.id,
          rec1: valorCampo(alunoId, 'rec1'),
          rec2: valorCampo(alunoId, 'rec2')
        };
        payload[campo] = marcou;
        // também envia o outro trocar para preservar estado? não necessário: backend preserva.
        chk.disabled = true;
        Api.salvarRecuperacao(payload).then(function (res) {
          ESTADO.recuperacoes[alunoId] = res;
          Ui.toast(marcou
            ? 'Troca aplicada na nota do bimestre (você pode desfazer).'
            : 'Troca desfeita. A nota original do bimestre foi restaurada.', 'sucesso');
          // Recarrega para refletir a nota trocada/restaurada na tabela/aba Turmas
          if (Estado.limparGradeCache) Estado.limparGradeCache(turma.id);
          ESTADO.chave = null;
          carregar(container, true);
        }).catch(function (erro) {
          chk.checked = !marcou;
          chk.disabled = false;
          Ui.toast(erro.message || 'Não foi possível aplicar a troca.', 'erro');
        });
      });
    });

    Ui.qsa('[data-rec-desfazer]', container).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var campo = btn.getAttribute('data-rec-desfazer'); // trocar1|trocar2
        var alunoId = btn.getAttribute('data-aluno');
        var payload = {
          alunoId: alunoId,
          materiaId: materia.id,
          rec1: valorCampo(alunoId, 'rec1'),
          rec2: valorCampo(alunoId, 'rec2')
        };
        payload[campo] = false;
        btn.disabled = true;
        Api.salvarRecuperacao(payload).then(function (res) {
          ESTADO.recuperacoes[alunoId] = res;
          Ui.toast('Troca desfeita. A nota original do bimestre foi restaurada.', 'sucesso');
          if (Estado.limparGradeCache) Estado.limparGradeCache(turma.id);
          ESTADO.chave = null;
          carregar(container, true);
        }).catch(function (erro) {
          btn.disabled = false;
          Ui.toast(erro.message || 'Não foi possível desfazer a troca.', 'erro');
        });
      });
    });
  }

  return { render: render };
})();
