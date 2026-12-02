#!/usr/bin/env bash
H='Authorization: Bearer dev-token'; J='Content-Type: application/json'
API=localhost:8787/api
P=e116bd22-df59-4ccc-ac7f-6515c5ad0ee9        # projeto de teste
LECUN=dc12f3e6-b925-485f-b7ab-b4767c5c962b    # obra importada por DOI
BOOK=16a47595-ee0a-4391-985b-9c53fb564d24     # livro Severino 2016

version() { curl -s $API/projects/$P -H "$H" | grep -o '"version":[0-9]*' | head -1 | cut -d: -f2; }

echo "1) adicionar LeCun (esperado: 201, citeKey lecun2015)"
curl -s -X POST $API/projects/$P/works -H "$H" -H "$J" -d "{\"workId\":\"$LECUN\"}"; echo; echo

echo "2) de novo (esperado: 200, created:false)"
curl -s -X POST $API/projects/$P/works -H "$H" -H "$J" -d "{\"workId\":\"$LECUN\"}"; echo; echo

echo "3) adicionar livro Severino 2016 (esperado: 201, citeKey severino2016)"
curl -s -X POST $API/projects/$P/works -H "$H" -H "$J" -d "{\"workId\":\"$BOOK\"}"; echo; echo

echo "4) segundo livro do mesmo autor/ano (esperado: citeKey severino2016a)"
BOOK2=$(curl -s -X POST $API/works -H "$H" -H "$J" \
  -d '{"csl":{"type":"book","title":"Outro livro","author":[{"family":"Severino","given":"Antônio Joaquim"}],"issued":{"date-parts":[[2016]]}}}' \
  | sed -n 's/.*"work":{"id":"\([^"]*\)".*/\1/p')
curl -s -X POST $API/projects/$P/works -H "$H" -H "$J" -d "{\"workId\":\"$BOOK2\"}"; echo; echo

echo "5) obra inexistente (esperado: 404 WORK_NOT_FOUND)"
curl -s -X POST $API/projects/$P/works -H "$H" -H "$J" -d '{"workId":"obra-que-nao-existe"}'; echo; echo

echo "6) citação de LeCun agora aceita (esperado: success, citationCount 1)"
V=$(version)
curl -s -X PUT $API/projects/$P -H "$H" -H "$J" \
  -d "{\"version\":$V,\"content\":{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"citation\",\"attrs\":{\"nodeId\":\"c1\",\"workId\":\"$LECUN\",\"kind\":\"indirect\"}}]}]}}"; echo; echo

echo "7) citação direta sem página (esperado: 400, 'exige página')"
V=$(version)
curl -s -X PUT $API/projects/$P -H "$H" -H "$J" \
  -d "{\"version\":$V,\"content\":{\"type\":\"doc\",\"content\":[{\"type\":\"paragraph\",\"content\":[{\"type\":\"citation\",\"attrs\":{\"nodeId\":\"c2\",\"workId\":\"$LECUN\",\"kind\":\"direct_short\"}}]}]}}"; echo; echo

echo "8) remover obra citada (esperado: 409 WORK_CITED_IN_TEXT)"
curl -s -X DELETE $API/projects/$P/works/$LECUN -H "$H"; echo; echo

echo "9) tirar a citação e remover de novo (esperado: success, depois deleted:true)"
V=$(version)
curl -s -X PUT $API/projects/$P -H "$H" -H "$J" -d "{\"version\":$V,\"content\":{\"type\":\"doc\",\"content\":[]}}"; echo
curl -s -X DELETE $API/projects/$P/works/$LECUN -H "$H"; echo; echo

echo "10) listar obras do projeto"
curl -s $API/projects/$P/works -H "$H"; echo