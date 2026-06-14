const pdfInput = document.getElementById("pdfInput");
const pdfStatus = document.getElementById("pdfStatus");
const audioInput = document.getElementById("audioInput");
const audioStatus = document.getElementById("audioStatus");
const chatForm = document.getElementById("chatForm");
const userInput = document.getElementById("userInput");
const chat = document.getElementById("chat");

let textoDoPdf = "";
let textoDoAudio = "";

pdfInput.addEventListener("change", async function () {
  const arquivo = pdfInput.files[0];

  if (!arquivo) {
    pdfStatus.textContent = "Nenhum PDF carregado.";
    textoDoPdf = "";
    return;
  }

  pdfStatus.textContent = "Lendo PDF...";

  try {
    textoDoPdf = await extrairTextoDoPdf(arquivo);

    pdfStatus.textContent = `PDF carregado com sucesso: ${arquivo.name}`;

    adicionarMensagem(
      "PDF carregado. Agora você pode fazer perguntas sobre o conteúdo.",
      "bot"
    );
  } catch (error) {
    pdfStatus.textContent = "Erro ao ler o PDF.";
    textoDoPdf = "";
    console.error("Erro ao ler PDF:", error);
  }
});

async function extrairTextoDoPdf(arquivo) {
  const arrayBuffer = await arquivo.arrayBuffer();

  const pdf = await pdfjsLib.getDocument({
    data: arrayBuffer
  }).promise;

  let textoCompleto = "";

  const limiteDePaginas = Math.min(pdf.numPages, 5);

  for (let numeroPagina = 1; numeroPagina <= limiteDePaginas; numeroPagina++) {
    const pagina = await pdf.getPage(numeroPagina);
    const conteudo = await pagina.getTextContent();

    const textoDaPagina = conteudo.items
      .map(function (item) {
        return item.str;
      })
      .join(" ");

    textoCompleto += `\n\nPágina ${numeroPagina}:\n${textoDaPagina}`;
  }

  return textoCompleto;
}

audioInput.addEventListener("change", async function () {
  const arquivo = audioInput.files[0];

  if (!arquivo) {
    audioStatus.textContent = "Nenhum áudio carregado.";
    textoDoAudio = "";
    return;
  }

  audioStatus.textContent = "Transcrevendo áudio. Aguarde...";

  const formData = new FormData();
  formData.append("audio", arquivo);

  try {
    const resposta = await fetch("http://127.0.0.1:5000/transcrever-audio", {
      method: "POST",
      body: formData
    });

    if (!resposta.ok) {
      throw new Error("Erro ao transcrever áudio.");
    }

    const dados = await resposta.json();

    textoDoAudio = dados.texto;

    audioStatus.textContent = `Áudio carregado e transcrito com sucesso: ${arquivo.name}`;

    adicionarMensagem(
      "Áudio transcrito. Agora você pode fazer perguntas sobre o conteúdo falado.",
      "bot"
    );
  } catch (error) {
    audioStatus.textContent = "Erro ao transcrever o áudio.";
    textoDoAudio = "";
    console.error("Erro ao transcrever áudio:", error);
  }
});

chatForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const pergunta = userInput.value.trim();

  if (pergunta === "") {
    return;
  }

  adicionarMensagem(pergunta, "user");
  userInput.value = "";

  adicionarMensagem("Pensando...", "bot");

  try {
    const resposta = await enviarParaOllama(pergunta);

    removerMensagemPensando();
    adicionarMensagem(resposta, "bot");
  } catch (error) {
    removerMensagemPensando();

    adicionarMensagem(
      "Erro ao conectar com o Ollama. Verifique se o Ollama está rodando.",
      "bot"
    );

    console.error("Erro ao conectar com o Ollama:", error);
  }
});

function adicionarMensagem(texto, tipo) {
  const mensagem = document.createElement("div");

  mensagem.classList.add("message", tipo);
  mensagem.textContent = texto;

  chat.appendChild(mensagem);
  chat.scrollTop = chat.scrollHeight;
}

function removerMensagemPensando() {
  const mensagensBot = document.querySelectorAll(".message.bot");
  const ultimaMensagem = mensagensBot[mensagensBot.length - 1];

  if (ultimaMensagem && ultimaMensagem.textContent === "Pensando...") {
    ultimaMensagem.remove();
  }
}

async function enviarParaOllama(pergunta) {
  let perguntaFinal = pergunta;

  const perguntaMinuscula = pergunta.toLowerCase();

  const usuarioQuerTranscricao =
    perguntaMinuscula.includes("transcreva") ||
    perguntaMinuscula.includes("transcrição") ||
    perguntaMinuscula.includes("transcricao") ||
    perguntaMinuscula.includes("o que foi falado") ||
    perguntaMinuscula.includes("texto do áudio") ||
    perguntaMinuscula.includes("texto do audio") ||
    perguntaMinuscula.includes("mostre a transcrição") ||
    perguntaMinuscula.includes("mostre a transcricao");

  if (textoDoAudio !== "" && usuarioQuerTranscricao) {
    return textoDoAudio;
  }

  if (textoDoPdf !== "") {
    perguntaFinal = `
Use o texto do PDF abaixo como contexto.

Regras obrigatórias:
- Responda somente com base no PDF.
- Responda em português.
- Seja direto.
- Se a pergunta pedir quantidade de linhas, respeite exatamente esse limite.
- Não ultrapasse o limite pedido pelo usuário.
- Não invente informações que não estejam no PDF.

Texto do PDF:
${textoDoPdf}

Pergunta do usuário:
${pergunta}
`;
  }

  if (textoDoAudio !== "") {
    perguntaFinal = `
Use a transcrição do áudio abaixo como contexto.

Regras obrigatórias:
- Responda somente com base no áudio transcrito.
- Responda em português.
- Seja direto.
- Se a pergunta pedir a transcrição, copie exatamente a transcrição disponível.
- Se a pergunta pedir resumo, resuma somente o que aparece na transcrição.
- Se a pergunta pedir quantidade de linhas, respeite exatamente esse limite.
- Não invente informações que não estejam na transcrição.

Transcrição do áudio:
${textoDoAudio}

Pergunta do usuário:
${pergunta}
`;
  }

  const resposta = await fetch("http://localhost:11434/api/chat", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: "phi3",
      messages: [
        {
          role: "system",
          content:
            "Você é um assistente educacional. Responda sempre em português. Seja claro, direto e não invente informações. Quando houver PDF ou áudio como contexto, use somente esse contexto. Se o usuário pedir transcrição literal, copie a transcrição exatamente."
        },
        {
          role: "user",
          content: perguntaFinal
        }
      ],
      stream: false
    })
  });

  if (!resposta.ok) {
    throw new Error("Erro na resposta do Ollama");
  }

  const dados = await resposta.json();

  return dados.message.content;
}