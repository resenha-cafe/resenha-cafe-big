#!/usr/bin/env bash
H='Authorization: Bearer dev-token'
J='Content-Type: application/json'
U=localhost:8787/api/works

echo "1) importar por DOI (esperado: 201, created:true)"
curl -s -X POST $U -H "$H" -H "$J" -d '{"doi":"10.1038/nature14539"}'; echo; echo

echo "2) mesmo DOI de novo (esperado: 200, created:false)"
curl -s -X POST $U -H "$H" -H "$J" -d '{"doi":"10.1038/nature14539"}'; echo; echo

echo "3) livro manual sem DOI (esperado: 201)"
curl -s -X POST $U -H "$H" -H "$J" -d '{"csl":{"type":"book","title":"Metodologia do trabalho científico","author":[{"family":"Severino","given":"Antônio Joaquim"}],"issued":{"date-parts":[[2016]]},"publisher":"Cortez","publisher-place":"São Paulo"}}'; echo; echo

echo "4) csl inválido (esperado: 400 com a lista de erros)"
curl -s -X POST $U -H "$H" -H "$J" -d '{"csl":{"type":"book"}}'; echo; echo

echo "5) listar (esperado: firstAuthor, year e doi preenchidos)"
curl -s $U -H "$H"; echo