from flask import Flask, request, jsonify
from flask_cors import CORS
import whisper
import os
import tempfile

app = Flask(__name__)
CORS(app)

print("Carregando modelo Whisper...")
modelo = whisper.load_model("small")
print("Modelo Whisper carregado com sucesso.")


@app.route("/", methods=["GET"])
def home():
    return "Servidor de transcrição está rodando."


@app.route("/transcrever-audio", methods=["POST"])
def transcrever_audio():
    if "audio" not in request.files:
        return jsonify({"erro": "Nenhum arquivo de áudio enviado."}), 400

    arquivo = request.files["audio"]

    if arquivo.filename == "":
        return jsonify({"erro": "Nome do arquivo inválido."}), 400

    extensao = os.path.splitext(arquivo.filename)[1]

    with tempfile.NamedTemporaryFile(delete=False, suffix=extensao) as arquivo_temp:
        caminho_audio = arquivo_temp.name
        arquivo.save(caminho_audio)

    try:
        resultado = modelo.transcribe(caminho_audio, language="pt")
        texto = resultado["text"]

        return jsonify({
            "mensagem": "Áudio transcrito com sucesso.",
            "texto": texto
        })

    except Exception as erro:
        return jsonify({
            "erro": "Erro ao transcrever o áudio.",
            "detalhes": str(erro)
        }), 500

    finally:
        if os.path.exists(caminho_audio):
            os.remove(caminho_audio)


if __name__ == "__main__":
    app.run(port=5000, debug=True)