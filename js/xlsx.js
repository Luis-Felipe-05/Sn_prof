/**
 * Gerador de arquivo .xlsx direto no navegador, sem dependências.
 *
 * Monta um pacote OOXML mínimo (planilhas + estilos) e o compacta no formato
 * ZIP usando o método "stored", que não exige compressão. Serve para baixar
 * relatórios de somente leitura: nada é enviado nem gravado.
 */
var Xlsx = (function () {
  var NS_PRINCIPAL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
  var NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  var NS_PACOTE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
  var NS_TIPOS = 'http://schemas.openxmlformats.org/package/2006/content-types';
  var tabelaCrc = null;

  function crcTable() {
    if (tabelaCrc) return tabelaCrc;
    tabelaCrc = new Uint32Array(256);
    for (var n = 0; n < 256; n++) {
      var c = n;
      for (var k = 0; k < 8; k++) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      tabelaCrc[n] = c >>> 0;
    }
    return tabelaCrc;
  }

  function crc32(bytes) {
    var tabela = crcTable();
    var crc = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      crc = tabela[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function utf8(texto) {
    if (typeof TextEncoder === 'function') {
      return new TextEncoder().encode(texto);
    }
    var codificado = unescape(encodeURIComponent(String(texto)));
    var bytes = new Uint8Array(codificado.length);
    for (var i = 0; i < codificado.length; i++) {
      bytes[i] = codificado.charCodeAt(i) & 0xff;
    }
    return bytes;
  }

  function escaparXml(valor) {
    return String(valor === null || valor === undefined ? '' : valor)
      // Caracteres de controle não são válidos em XML 1.0.
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function letraColuna(indice) {
    var letras = '';
    var numero = indice + 1;
    while (numero > 0) {
      var resto = (numero - 1) % 26;
      letras = String.fromCharCode(65 + resto) + letras;
      numero = Math.floor((numero - 1) / 26);
    }
    return letras;
  }

  function nomeSeguro(nome, usados) {
    var base = String(nome || 'Planilha')
      .replace(/[\\/?*\[\]:]/g, '_')
      .trim()
      .slice(0, 31) || 'Planilha';
    var candidato = base;
    var numero = 2;
    while (usados[candidato.toLowerCase()]) {
      var sufixo = ' (' + numero++ + ')';
      candidato = base.slice(0, 31 - sufixo.length) + sufixo;
    }
    usados[candidato.toLowerCase()] = true;
    return candidato;
  }

  function numeroSeguro(valor) {
    if (typeof valor !== 'number' && typeof valor !== 'string') return null;
    if (String(valor).trim() === '') return null;
    var numero = Number(valor);
    return isFinite(numero) ? numero : null;
  }

  function celulaXml(referencia, valor, cabecalho) {
    var estilo = cabecalho ? ' s="1"' : '';
    var numero = numeroSeguro(valor);
    if (numero !== null && !cabecalho) {
      return '<c r="' + referencia + '"' + estilo + '><v>' + numero + '</v></c>';
    }
    var texto = valor === null || valor === undefined ? '' : String(valor);
    return (
      '<c r="' + referencia + '"' + estilo + ' t="inlineStr">' +
        '<is><t xml:space="preserve">' + escaparXml(texto) + '</t></is>' +
      '</c>'
    );
  }

  function planilhaXml(aba) {
    var linhas = aba.linhas || [];
    var colunas = (linhas[0] || []).length;
    var larguras = aba.larguras || [];

    var cols = larguras.length
      ? '<cols>' + larguras.map(function (largura, indice) {
          return '<col min="' + (indice + 1) + '" max="' + (indice + 1) +
            '" width="' + Number(largura) + '" customWidth="1"/>';
        }).join('') + '</cols>'
      : '';

    var linhasXml = linhas.map(function (linha, indiceLinha) {
      var celulas = (linha || []).map(function (valor, indiceColuna) {
        return celulaXml(
          letraColuna(indiceColuna) + (indiceLinha + 1),
          valor,
          indiceLinha === 0 && aba.cabecalho !== false
        );
      }).join('');
      return '<row r="' + (indiceLinha + 1) + '">' + celulas + '</row>';
    }).join('');

    var dimensao = linhas.length && colunas
      ? '<dimension ref="A1:' + letraColuna(colunas - 1) + linhas.length + '"/>'
      : '';

    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<worksheet xmlns="' + NS_PRINCIPAL + '">' +
        dimensao +
        '<sheetViews><sheetView workbookViewId="0"/></sheetViews>' +
        '<sheetFormatPr defaultRowHeight="15"/>' +
        cols +
        '<sheetData>' + linhasXml + '</sheetData>' +
      '</worksheet>'
    );
  }

  function estilosXml() {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<styleSheet xmlns="' + NS_PRINCIPAL + '">' +
        '<fonts count="2">' +
          '<font><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
          '<font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>' +
        '</fonts>' +
        '<fills count="2">' +
          '<fill><patternFill patternType="none"/></fill>' +
          '<fill><patternFill patternType="gray125"/></fill>' +
        '</fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        '<cellXfs count="2">' +
          '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
          '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
        '</cellXfs>' +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
      '</styleSheet>'
    );
  }

  function workbookXml(nomes) {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<workbook xmlns="' + NS_PRINCIPAL + '" xmlns:r="' + NS_REL + '">' +
        '<workbookPr/>' +
        '<bookViews><workbookView/></bookViews>' +
        '<sheets>' + nomes.map(function (nome, indice) {
          return '<sheet name="' + escaparXml(nome) + '" sheetId="' + (indice + 1) +
            '" r:id="rId' + (indice + 1) + '"/>';
        }).join('') + '</sheets>' +
        '<calcPr calcId="0"/>' +
      '</workbook>'
    );
  }

  function workbookRelsXml(quantidade) {
    var rels = [];
    for (var i = 1; i <= quantidade; i++) {
      rels.push(
        '<Relationship Id="rId' + i + '" Type="' + NS_REL + '/worksheet"' +
        ' Target="worksheets/sheet' + i + '.xml"/>'
      );
    }
    rels.push(
      '<Relationship Id="rId' + (quantidade + 1) + '" Type="' + NS_REL + '/styles"' +
      ' Target="styles.xml"/>'
    );
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PACOTE_REL + '">' + rels.join('') + '</Relationships>'
    );
  }

  function relsXml() {
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="' + NS_PACOTE_REL + '">' +
        '<Relationship Id="rId1" Type="' + NS_REL + '/officeDocument"' +
        ' Target="xl/workbook.xml"/>' +
      '</Relationships>'
    );
  }

  function contentTypesXml(quantidade) {
    var overrides = [
      '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>',
      '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
    ];
    for (var i = 1; i <= quantidade; i++) {
      overrides.push(
        '<Override PartName="/xl/worksheets/sheet' + i + '.xml"' +
        ' ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
      );
    }
    return (
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="' + NS_TIPOS + '">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        overrides.join('') +
      '</Types>'
    );
  }

  function escrever16(bytes, deslocamento, valor) {
    bytes[deslocamento] = valor & 0xff;
    bytes[deslocamento + 1] = (valor >>> 8) & 0xff;
  }

  function escrever32(bytes, deslocamento, valor) {
    bytes[deslocamento] = valor & 0xff;
    bytes[deslocamento + 1] = (valor >>> 8) & 0xff;
    bytes[deslocamento + 2] = (valor >>> 16) & 0xff;
    bytes[deslocamento + 3] = (valor >>> 24) & 0xff;
  }

  /** Monta um ZIP stored (sem compressão) com os arquivos informados. */
  function zip(arquivos) {
    var cabecalhos = [];
    var centrais = [];
    var dados = [];
    var deslocamento = 0;
    var tamanhoCentral = 0;
    var agora = new Date();
    var hora = (agora.getHours() << 11) | (agora.getMinutes() << 5) |
      Math.floor(agora.getSeconds() / 2);
    var data = ((agora.getFullYear() - 1980) << 9) | ((agora.getMonth() + 1) << 5) |
      agora.getDate();

    arquivos.forEach(function (arquivo) {
      var nome = utf8(arquivo.nome);
      var conteudo = arquivo.dados;
      var checksum = crc32(conteudo);

      var local = new Uint8Array(30 + nome.length);
      escrever32(local, 0, 0x04034b50);
      escrever16(local, 4, 20);
      escrever16(local, 6, 0x0800); // nomes em UTF-8
      escrever16(local, 8, 0); // stored
      escrever16(local, 10, hora);
      escrever16(local, 12, data);
      escrever32(local, 14, checksum);
      escrever32(local, 18, conteudo.length);
      escrever32(local, 22, conteudo.length);
      escrever16(local, 26, nome.length);
      escrever16(local, 28, 0);
      local.set(nome, 30);

      var central = new Uint8Array(46 + nome.length);
      escrever32(central, 0, 0x02014b50);
      escrever16(central, 4, 20);
      escrever16(central, 6, 20);
      escrever16(central, 8, 0x0800);
      escrever16(central, 10, 0);
      escrever16(central, 12, hora);
      escrever16(central, 14, data);
      escrever32(central, 16, checksum);
      escrever32(central, 20, conteudo.length);
      escrever32(central, 24, conteudo.length);
      escrever16(central, 28, nome.length);
      escrever16(central, 30, 0);
      escrever16(central, 32, 0);
      escrever16(central, 34, 0);
      escrever16(central, 36, 0);
      escrever32(central, 38, 0);
      escrever32(central, 42, deslocamento);
      central.set(nome, 46);

      cabecalhos.push(local);
      dados.push(conteudo);
      centrais.push(central);
      deslocamento += local.length + conteudo.length;
      tamanhoCentral += central.length;
    });

    var fim = new Uint8Array(22);
    escrever32(fim, 0, 0x06054b50);
    escrever16(fim, 4, 0);
    escrever16(fim, 6, 0);
    escrever16(fim, 8, arquivos.length);
    escrever16(fim, 10, arquivos.length);
    escrever32(fim, 12, tamanhoCentral);
    escrever32(fim, 16, deslocamento);
    escrever16(fim, 20, 0);

    var tamanho = deslocamento + tamanhoCentral + fim.length;
    var resultado = new Uint8Array(tamanho);
    var posicao = 0;
    for (var i = 0; i < arquivos.length; i++) {
      resultado.set(cabecalhos[i], posicao);
      posicao += cabecalhos[i].length;
      resultado.set(dados[i], posicao);
      posicao += dados[i].length;
    }
    centrais.forEach(function (central) {
      resultado.set(central, posicao);
      posicao += central.length;
    });
    resultado.set(fim, posicao);
    return resultado;
  }

  /** Devolve o arquivo .xlsx como Blob. */
  function gerar(abas) {
    var lista = (abas || []).filter(function (aba) {
      return aba && Array.isArray(aba.linhas);
    });
    if (!lista.length) throw new Error('Não há dados para exportar.');

    var usados = {};
    var nomes = lista.map(function (aba) {
      return nomeSeguro(aba.nome, usados);
    });

    var arquivos = [
      { nome: '[Content_Types].xml', dados: utf8(contentTypesXml(lista.length)) },
      { nome: '_rels/.rels', dados: utf8(relsXml()) },
      { nome: 'xl/workbook.xml', dados: utf8(workbookXml(nomes)) },
      { nome: 'xl/_rels/workbook.xml.rels', dados: utf8(workbookRelsXml(lista.length)) },
      { nome: 'xl/styles.xml', dados: utf8(estilosXml()) }
    ];
    lista.forEach(function (aba, indice) {
      arquivos.push({
        nome: 'xl/worksheets/sheet' + (indice + 1) + '.xml',
        dados: utf8(planilhaXml(aba))
      });
    });

    return new Blob([zip(arquivos)], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    });
  }

  /** Gera e dispara o download do arquivo no navegador. */
  function baixar(nomeArquivo, abas) {
    var blob = gerar(abas);
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = String(nomeArquivo || 'exportacao.xlsx').replace(/[\\/]/g, '_');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 30000);
  }

  return { gerar: gerar, baixar: baixar };
})();
