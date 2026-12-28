// Rodar com: node test/profile-utils.test.js
const assert = require('node:assert');
const path = require('node:path');
const U = require('../src/services/profile-utils.js');
const XLSX = require(path.join(__dirname, '../src/lib/xlsx.full.min.js'));

const tests = {
  'telefone com e sem +55, com 8 e 9 dígitos'() {
    assert.equal(U.normalizePhone('+55 22 99999-8888'), '5522999998888');
    assert.equal(U.normalizePhone('(22) 99999-8888'), '5522999998888');
    assert.equal(U.normalizePhone('5522999998888'), '5522999998888');
    assert.equal(U.normalizePhone('022 99999-8888'), '5522999998888');
    assert.equal(U.normalizePhone('+55 22 2774-5253'), '552227745253');
    assert.equal(U.normalizePhone('(22) 2774-5253'), '552227745253');
    assert.equal(U.normalizePhone('(55) 99999-8888'), '5555999998888');
  },
  'telefone inválido'() {
    for (const t of ['', undefined, '99999-8888', '0800 123 4567', '(20) 99999-8888', '+1 212 555 0100', '(22) 89999-8888', '22 1234'])
      assert.equal(U.normalizePhone(t), '', String(t));
  },
  'endereço completo'() {
    assert.deepEqual(U.parseAddress('R. das Flores, 123 - Sala 2 - Centro, Rio das Ostras - RJ, 28890-000'), {
      rua: 'R. das Flores', numero: '123', complemento: 'Sala 2', bairro: 'Centro', cidade: 'Rio das Ostras', uf: 'RJ', cep: '28890-000',
    });
    assert.deepEqual(U.parseAddress('R. Itaperuna, 67 - Lote: 06 - Quadra: 64 - Jardim Mariléa, Rio das Ostras - RJ, 28896-076'), {
      rua: 'R. Itaperuna', numero: '67', complemento: 'Lote: 06 - Quadra: 64', bairro: 'Jardim Mariléa', cidade: 'Rio das Ostras', uf: 'RJ', cep: '28896-076',
    });
    const a = U.parseAddress('Avenida Governador Roberto Silveira, Av. Costa Azul, 665, Rio das Ostras - RJ, 28890-000');
    assert.deepEqual([a.rua, a.numero, a.bairro, a.cidade], ['Avenida Governador Roberto Silveira, Av. Costa Azul', '665', '', 'Rio das Ostras']);
    const b = U.parseAddress('Comercial Porto Florido II - RJ-106, 4473 - Sl 102 - Balneário Remanso, Rio das Ostras - RJ, 28890-000');
    assert.deepEqual([b.numero, b.complemento, b.bairro], ['4473', 'Sl 102', 'Balneário Remanso']);
    for (const n of ['nº 59', 'N° 59', 'n. 59', 'n 59', 'NÚMERO 59', 'número: 59', 'nº59']) {
      assert.equal(U.parseAddress(`R. A, ${n} - Lj 3 - Centro, Macaé - RJ`).numero, '59', n);
    }
    const c = U.parseAddress('R. A, 10 - Loja 3, Macaé - RJ');
    assert.deepEqual([c.complemento, c.bairro], ['Loja 3', '']);
  },
  'endereço sem número, sem CEP e irreconhecível'() {
    const semNumero = U.parseAddress('R. das Flores - Centro, Rio das Ostras - RJ, 28890-000');
    assert.deepEqual([semNumero.rua, semNumero.numero, semNumero.bairro], ['R. das Flores', '', 'Centro']);
    const semCep = U.parseAddress('R. das Flores, 123 - Centro, Rio das Ostras - RJ');
    assert.deepEqual([semCep.rua, semCep.numero, semCep.cidade, semCep.uf, semCep.cep], ['R. das Flores', '123', 'Rio das Ostras', 'RJ', '']);
    const so = U.parseAddress('Rio das Ostras - RJ');
    assert.deepEqual([so.rua, so.cidade, so.uf], ['', 'Rio das Ostras', 'RJ']);
    const nada = U.parseAddress('Perto da praia, ao lado do posto');
    assert.deepEqual(Object.values(nada), ['Perto da praia, ao lado do posto', '', '', '', '', '', '']);
    assert.equal(Object.values(U.parseAddress(undefined)).join(''), '');
  },
  'nome sem o sufixo de link visitado'() {
    assert.equal(U.cleanName('Clínica A·Link acessado'), 'Clínica A');
    assert.equal(U.crmRows([{ 'Business Name': 'B · Visited link', 'Phone Number': '(22) 99999-8888' }]).rows[0].nome, 'B');
  },
  'tags em minúsculas, sem repetir, com limite e sem separadores'() {
    assert.equal(U.buildTags(['Pizzaria', 'Rio das Ostras', 'pizzaria']), 'pizzaria;rio das ostras');
    assert.equal(U.buildTags(['a;b|c', '', undefined]), 'a b c');
    assert.equal(U.buildTags(['x'.repeat(60)]).length, 40);
    assert.equal(U.searchCity('Rio das Ostras · ponto 3 (-22.5270, -41.9450)'), 'Rio das Ostras');
    assert.equal(U.searchCity('-22.5270, -41.9450'), '');
  },
  'CSV com vírgula, aspas, acento e quebra de linha'() {
    const csv = U.toCsv(['nome', 'tags'], [{ nome: 'Pão, "Café"\nLtda', tags: 'açaí' }]);
    assert.equal(csv, 'nome,tags\n"Pão, ""Café""\nLtda",açaí\n');
    assert.equal(U.toCsv(U.CRM_COLUMNS, []), 'nome,telefone,email,rua,numero,complemento,bairro,cidade,uf,cep,tags\n');
  },
  '0, "não tem", "não carregou" e vazio saem diferentes no CSV e no XLSX'() {
    const values = [0, U.NAO_TEM, U.NAO_CARREGOU, ''];
    assert.deepEqual(values.map(U.csvCell), ['0', 'não tem', 'não carregou', '']);
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([values.map(U.cellValue)]), 'x');
    const read = XLSX.read(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
    assert.deepEqual(XLSX.utils.sheet_to_json(read.Sheets.x, { header: 1, defval: '' })[0], values);
    assert.equal(U.cellValue(false), '');
    assert.equal(U.cellValue(null), '');
  },
  'resposta em 5 dias, em 6 dias e sem data exata'() {
    const at = new Date(2026, 10, 9, 23, 0).getTime();
    const reply = (day) => ({ at, replied: true, replyAt: new Date(2026, 10, day, 8, 0).getTime() });
    const none = { at, replied: false, replyAt: null };
    assert.deepEqual(Object.values(U.countReplies([reply(14), none])), [2, 1, 1]);
    assert.deepEqual(Object.values(U.countReplies([reply(15), none])), [2, 1, 0]);
    assert.deepEqual(Object.values(U.countReplies([{ at, replied: true, replyAt: null }, reply(14)])), [2, 2, U.NAO_CARREGOU]);
    assert.deepEqual(Object.values(U.countReplies([])), [0, 0, 0]);
  },
  'avaliação guarda só datas'() {
    const us = 1796688639709482;
    const review = (reply) => [['id', [null, null, us, us, ['Nome de Pessoa']], ['texto'], reply]];
    assert.deepEqual(U.readReview(review(null)), { at: us / 1000, replied: false, replyAt: null });
    assert.deepEqual(U.readReview(review([null, us, us, '2 dias atrás'])), { at: us / 1000, replied: true, replyAt: us / 1000 });
    assert.equal(U.readReview(review([null, null, null, '2 dias atrás'])).replyAt, null);
    assert.throws(() => U.readReview([['id', []]]));
  },
  'perfil: ausente vira "não tem" ou 0; formato estranho vira "não carregou"'() {
    const vazio = U.readPlace([]);
    assert.deepEqual(vazio, {
      Descrição: 'não tem', Horários: 'não tem', Feriados: 'não tem', Postagens: 0, 'Última postagem': 'não tem', Serviços: 0, 'Serviços com descrição': 0,
    });
    const p = [];
    p[122] = [['Empresa', 'url'], null, 1];
    p[125] = [[[null, null, null, 4]]];
    p[154] = 7;
    p[203] = [[['segunda-feira']]];
    assert.ok(Object.values(U.readPlace(p)).every((v) => v === U.NAO_CARREGOU));
    assert.ok(U.hasOnlyOldPosts(p));
  },
  'perfil: horários, feriado informado, postagens e serviços'() {
    const p = [];
    p[203] = [[
      ...[1, 2, 3, 6, 7].map((n) => [`dia ${n}`, n, [2026, 12, 20 + n], [['Fechado']]]),
      ['sexta-feira', 5, [2026, 12, 25], [['Fechado']], 0, 1, ['Horário no Natal', 'Natal', 1]],
      ['quinta-feira', 4, [2026, 12, 24], [['08:00–12:00'], ['13:00–18:00']], 0, 1, ['Pode afetar', 'Véspera', 2]],
    ]];
    p[122] = [['E'], [[null, null, [1797254503]], [null, null, [1790000000]]]];
    p[125] = [[[null, [[['Dentista'], [[[['Canal', '']], [['Raio-X', 'Digital']]]]]]]]];
    const r = U.readPlace(p);
    assert.match(r.Horários, /^dia 1: Fechado; .*quinta-feira: 08:00–12:00, 13:00–18:00; sexta-feira: Fechado \(Natal\); dia 6/);
    assert.equal(r.Feriados, '2026-12-25 Natal: Fechado');
    assert.deepEqual([r.Postagens, r['Última postagem']], [2, U.isoDate(1797254503000)]);
    assert.deepEqual([r.Serviços, r['Serviços com descrição']], [2, 1]);
  },
  'perfil encurtado pelo Google e versão limitada'() {
    const p = U.expandFields(['a', ['b'], { 172: [[]], 155: [['Texto']] }]);
    assert.deepEqual([p[0], p[1], p[154], p.length], ['a', ['b'], [['Texto']], 172]);
    assert.ok(U.isFullPlace(p));
    assert.ok(!U.isFullPlace(['a']));
    const umDia = [];
    umDia[203] = [[['segunda-feira', 1, [2026, 12, 28], [['Fechado']]]]];
    assert.equal(U.readPlace(umDia).Horários, U.NAO_CARREGOU);
    const semHorario = [];
    semHorario[203] = [null, [null, null, null, 1, ['Aberto agora']], 1];
    assert.equal(U.readPlace(semHorario).Horários, U.NAO_TEM);
  },
  'fotos do dono: ignora vídeo e só dá a data com a lista completa'() {
    const photo = (date, video) => {
      const x = [];
      x[21] = [];
      x[21][6] = [];
      x[21][6][8] = date;
      if (video) x[26] = [1];
      return x;
    };
    const items = [photo([2021, 3, 8, 1]), photo([2026, 8, 6, 1]), photo([2026, 10, 6, 1], true)];
    assert.deepEqual(Object.values(U.readOwnerPhotos(items, true)), [2, '2026-08-06']);
    assert.deepEqual(Object.values(U.readOwnerPhotos(items, false)), [U.NAO_CARREGOU, U.NAO_CARREGOU]);
    assert.deepEqual(Object.values(U.readOwnerPhotos(Array(12).fill(items[0]), false)), [10, U.NAO_CARREGOU]);
    assert.deepEqual(Object.values(U.readOwnerPhotos([items[2]], true)), [0, U.NAO_TEM]);
  },
  'catálogo de produtos'() {
    const html = (data) => `x AF_initDataCallback({key: 'ds:0', hash: '1', data:${JSON.stringify(data)}, sideChannel: {}}); y`;
    const cat = ['1', 'Colchões', null, [['9', 'A', 'desc', [[null, ['u'], 1, 1]]], ['8', 'B', null, [[null, ['u'], 1, 1]]]]];
    assert.deepEqual(Object.values(U.readCatalog(html([['Loja'], [[cat]]]), 'Loja')), [2, 1]);
    assert.deepEqual(Object.values(U.readCatalog(html([['Loja'], []]), 'Loja')), [0, 0]);
    assert.throws(() => U.readCatalog(html([['Outra'], []]), 'Loja'));
    assert.throws(() => U.readCatalog('<html></html>', 'Loja'));
  },
  'identidade da empresa pelo Place ID ou pelo link'() {
    const chij = 'ChIJAerB8F_BmQARZAb0ukJkOzw';
    const url = `https://www.google.com/maps/place/X/data=!4m7!3m6!1s0x99c15ff0c1ea01:0x3c3b6442baf40664!19s${chij}`;
    const ids = U.companyIds({ 'Google Maps URL': url });
    assert.deepEqual([ids.chij, ids.hex, ids.key], [chij, '0x99c15ff0c1ea01:0x3c3b6442baf40664', chij]);
    const p = [];
    p[10] = '0x99c15ff0c1ea01:0x3c3b6442baf40664';
    assert.ok(U.samePlace(ids, p));
    p[10] = '0x1:0x2';
    assert.ok(!U.samePlace(ids, p));
  },
  'exportação: contatos, motivos e mesmo telefone nos dois arquivos'() {
    const base = { 'Business Name': 'A', 'Search Term': 'Dentista', Category: 'Dentista', Address: 'R. X, 1 - Centro, Macaé - RJ' };
    const items = [
      { ...base, 'Phone Number': '(22) 99999-8888', 'Review Count': 0 },
      { ...base, 'Phone Number': '+55 22 99999-8888' },
      { ...base, 'Phone Number': '0800 123 4567' },
      { ...base },
      { ...base, 'Phone Number': '(22) 2222-3333' },
    ];
    const { rows, skipped } = U.crmRows(items);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].tags, 'dentista;macaé');
    assert.deepEqual(skipped, { semTelefone: 1, telefoneInvalido: 1, telefoneFixo: 1, telefoneRepetido: 1 });
    const row = U.analysisRow(items[0]);
    assert.deepEqual(Object.keys(row), U.ANALYSIS_COLUMNS);
    assert.equal(row.Telefone, rows[0].telefone);
    assert.equal(row['Total de avaliações'], 0);
    assert.deepEqual([row.Descrição, row.Produtos, row['Coletado em']], [U.NAO_CARREGOU, U.NAO_CARREGOU, '']);
    const done = U.analysisRow(items[0], { fields: { Produtos: 0 }, collectedAt: '2026-12-28' });
    assert.deepEqual([done.Produtos, done.Serviços, done['Coletado em']], [0, U.NAO_CARREGOU, '2026-12-28']);
  },
};

let failures = 0;
for (const [name, run] of Object.entries(tests)) {
  try {
    run();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`ERRO ${name}\n     ${e.message}`);
  }
}
console.log(`\n${Object.keys(tests).length - failures} de ${Object.keys(tests).length} testes passaram`);
process.exitCode = failures ? 1 : 0;
