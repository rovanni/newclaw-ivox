"""Texto da resposta → pedaços para a síntese, um de cada vez (ADR-030, H2 e D4).

Tudo aqui é forma do texto, nunca significado: a divisão segue pontuação e quebras de linha, e a limpeza tira só os sinais
de marcação que o sintetizador leria em voz alta. O texto completo continua na tela e no histórico do NewClaw.
"""

from __future__ import annotations

import re

# Pedaço máximo enviado de uma vez à síntese. Medido na Etapa 0 (Kokoro, resposta inteira de uma vez): 71 caracteres
# levaram 0,97 s e 234 levaram 3,39 s; o Pipecat avisa "contexto sem áudio" aos ~3 s. 160 fica abaixo disso com folga.
LIMITE_PADRAO = 160

_BLOCO_DE_CODIGO = re.compile(r"```.*?(?:```|\Z)", re.DOTALL)
_IMAGEM = re.compile(r"!\[([^\]]*)\]\([^)]*\)")
_LINK = re.compile(r"\[([^\]]+)\]\([^)]*\)")
_CODIGO_EM_LINHA = re.compile(r"`([^`]*)`")
_NEGRITO = re.compile(r"(\*\*|__)(.+?)\1")
_ITALICO = re.compile(r"(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])")
_TACHADO = re.compile(r"~~(.+?)~~")
_TITULO = re.compile(r"^\s{0,3}#{1,6}\s+", re.MULTILINE)
_CITACAO = re.compile(r"^\s{0,3}>\s?", re.MULTILINE)
_MARCADOR_DE_LISTA = re.compile(r"^\s*(?:[-*+•]|\d{1,3}[.)])\s+", re.MULTILINE)
_SEPARADOR_DE_TABELA = re.compile(r"^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$", re.MULTILINE)
_LINHA_HORIZONTAL = re.compile(r"^\s*(?:-{3,}|\*{3,}|_{3,})\s*$", re.MULTILINE)

# Emoji (ADR-048 do NewClaw, D4): a propriedade Unicode Extended_Pictographic, em faixas. O `re` do Python não conhece
# propriedades Unicode, e a base do ivox usa só a biblioteca padrão (pyproject.toml); por isso a tabela fica aqui, gerada
# pelo Node (v24.20.0, Unicode 17.0), que conhece a propriedade:
#   node -e 'for(let c=0;c<0x110000;c++)if(!(c>=0xD800&&c<=0xDFFF)&&/\p{Extended_Pictographic}/u.test(String.fromCodePoint(c)))console.log(c)'
# e juntando os números seguidos em faixas. A propriedade já inclui as faixas reservadas para emojis futuros, então a
# tabela envelhece devagar; para atualizar, rode o comando com um Node mais novo.
_FAIXAS_PICTOGRAFICAS = (
    (0x00A9, 0x00A9), (0x00AE, 0x00AE), (0x203C, 0x203C), (0x2049, 0x2049), (0x2122, 0x2122), (0x2139, 0x2139),
    (0x2194, 0x2199), (0x21A9, 0x21AA), (0x231A, 0x231B), (0x2328, 0x2328), (0x23CF, 0x23CF), (0x23E9, 0x23F3),
    (0x23F8, 0x23FA), (0x24C2, 0x24C2), (0x25AA, 0x25AB), (0x25B6, 0x25B6), (0x25C0, 0x25C0), (0x25FB, 0x25FE),
    (0x2600, 0x2604), (0x260E, 0x260E), (0x2611, 0x2611), (0x2614, 0x2615), (0x2618, 0x2618), (0x261D, 0x261D),
    (0x2620, 0x2620), (0x2622, 0x2623), (0x2626, 0x2626), (0x262A, 0x262A), (0x262E, 0x262F), (0x2638, 0x263A),
    (0x2640, 0x2640), (0x2642, 0x2642), (0x2648, 0x2653), (0x265F, 0x2660), (0x2663, 0x2663), (0x2665, 0x2666),
    (0x2668, 0x2668), (0x267B, 0x267B), (0x267E, 0x267F), (0x2692, 0x2697), (0x2699, 0x2699), (0x269B, 0x269C),
    (0x26A0, 0x26A1), (0x26A7, 0x26A7), (0x26AA, 0x26AB), (0x26B0, 0x26B1), (0x26BD, 0x26BE), (0x26C4, 0x26C5),
    (0x26C8, 0x26C8), (0x26CE, 0x26CF), (0x26D1, 0x26D1), (0x26D3, 0x26D4), (0x26E9, 0x26EA), (0x26F0, 0x26F5),
    (0x26F7, 0x26FA), (0x26FD, 0x26FD), (0x2702, 0x2702), (0x2705, 0x2705), (0x2708, 0x270D), (0x270F, 0x270F),
    (0x2712, 0x2712), (0x2714, 0x2714), (0x2716, 0x2716), (0x271D, 0x271D), (0x2721, 0x2721), (0x2728, 0x2728),
    (0x2733, 0x2734), (0x2744, 0x2744), (0x2747, 0x2747), (0x274C, 0x274C), (0x274E, 0x274E), (0x2753, 0x2755),
    (0x2757, 0x2757), (0x2763, 0x2764), (0x2795, 0x2797), (0x27A1, 0x27A1), (0x27B0, 0x27B0), (0x27BF, 0x27BF),
    (0x2934, 0x2935), (0x2B05, 0x2B07), (0x2B1B, 0x2B1C), (0x2B50, 0x2B50), (0x2B55, 0x2B55), (0x3030, 0x3030),
    (0x303D, 0x303D), (0x3297, 0x3297), (0x3299, 0x3299), (0x1F004, 0x1F004), (0x1F02C, 0x1F02F), (0x1F094, 0x1F09F),
    (0x1F0AF, 0x1F0B0), (0x1F0C0, 0x1F0C0), (0x1F0CF, 0x1F0D0), (0x1F0F6, 0x1F0FF), (0x1F170, 0x1F171), (0x1F17E, 0x1F17F),
    (0x1F18E, 0x1F18E), (0x1F191, 0x1F19A), (0x1F1AE, 0x1F1E5), (0x1F201, 0x1F20F), (0x1F21A, 0x1F21A), (0x1F22F, 0x1F22F),
    (0x1F232, 0x1F23A), (0x1F23C, 0x1F23F), (0x1F249, 0x1F25F), (0x1F266, 0x1F321), (0x1F324, 0x1F393), (0x1F396, 0x1F397),
    (0x1F399, 0x1F39B), (0x1F39E, 0x1F3F0), (0x1F3F3, 0x1F3F5), (0x1F3F7, 0x1F3FA), (0x1F400, 0x1F4FD), (0x1F4FF, 0x1F53D),
    (0x1F549, 0x1F54E), (0x1F550, 0x1F567), (0x1F56F, 0x1F570), (0x1F573, 0x1F57A), (0x1F587, 0x1F587), (0x1F58A, 0x1F58D),
    (0x1F590, 0x1F590), (0x1F595, 0x1F596), (0x1F5A4, 0x1F5A5), (0x1F5A8, 0x1F5A8), (0x1F5B1, 0x1F5B2), (0x1F5BC, 0x1F5BC),
    (0x1F5C2, 0x1F5C4), (0x1F5D1, 0x1F5D3), (0x1F5DC, 0x1F5DE), (0x1F5E1, 0x1F5E1), (0x1F5E3, 0x1F5E3), (0x1F5E8, 0x1F5E8),
    (0x1F5EF, 0x1F5EF), (0x1F5F3, 0x1F5F3), (0x1F5FA, 0x1F64F), (0x1F680, 0x1F6C5), (0x1F6CB, 0x1F6D2), (0x1F6D5, 0x1F6E5),
    (0x1F6E9, 0x1F6E9), (0x1F6EB, 0x1F6F0), (0x1F6F3, 0x1F6FF), (0x1F7DA, 0x1F7FF), (0x1F80C, 0x1F80F), (0x1F848, 0x1F84F),
    (0x1F85A, 0x1F85F), (0x1F888, 0x1F88F), (0x1F8AE, 0x1F8AF), (0x1F8BC, 0x1F8BF), (0x1F8C2, 0x1F8CF), (0x1F8D9, 0x1F8FF),
    (0x1F90C, 0x1F93A), (0x1F93C, 0x1F945), (0x1F947, 0x1F9FF), (0x1FA58, 0x1FA5F), (0x1FA6E, 0x1FAFF), (0x1FC00, 0x1FFFD),
)
# Sinais que só desenham emoji e não têm som: seletores de variação (FE0E/FE0F), junção (ZWJ), tecla (keycap), tons de
# pele (Emoji_Modifier), etiquetas de bandeira (tags) e as letras das bandeiras (Regional_Indicator).
_FAIXAS_DE_COMPONENTES = (
    (0xFE0E, 0xFE0F), (0x200D, 0x200D), (0x20E3, 0x20E3), (0x1F3FB, 0x1F3FF), (0xE0020, 0xE007F), (0x1F1E6, 0x1F1FF),
)


def _classe(faixas: tuple[tuple[int, int], ...]) -> str:
    return "".join(re.escape(chr(a)) if a == b else f"{re.escape(chr(a))}-{re.escape(chr(b))}" for a, b in faixas)


_SIMBOLO = f"[{_classe(_FAIXAS_PICTOGRAFICAS)}{_classe(_FAIXAS_DE_COMPONENTES)}]"
# Emoji antes de pontuação sai junto com o espaço que o separava dela ("feito ✅." → "feito."); no resto, vira espaço,
# para não colar as palavras dos dois lados ("Sol☀️forte" → "Sol forte").
_EMOJI_ANTES_DE_PONTUACAO = re.compile(rf"[ \t]*{_SIMBOLO}+(?=[ \t]*[.,;:!?…])")
_EMOJI = re.compile(rf"{_SIMBOLO}+")

# Fim de frase: pontuação final seguida de espaço. "3.5" e "www.x.com" não se partem porque não têm espaço depois.
_FIM_DE_FRASE = re.compile(r"(?<=[.!?…])\s+")
# Onde partir uma frase longa demais, em ordem de preferência.
_PAUSAS = (re.compile(r"[;:]\s"), re.compile(r",\s"), re.compile(r"\s"))


def limpar_marcacao(texto: str) -> str:
    """Tira a marcação Markdown e os emojis, que virariam ruído falado. Blocos de código não são falados (ficam na tela)."""
    texto = _BLOCO_DE_CODIGO.sub("\n", texto)
    texto = _EMOJI_ANTES_DE_PONTUACAO.sub("", texto)
    texto = _EMOJI.sub(" ", texto)
    texto = _IMAGEM.sub(r"\1", texto)
    texto = _LINK.sub(r"\1", texto)
    texto = _CODIGO_EM_LINHA.sub(r"\1", texto)
    texto = _NEGRITO.sub(r"\2", texto)
    texto = _TACHADO.sub(r"\1", texto)
    texto = _ITALICO.sub(r"\1", texto)
    texto = _SEPARADOR_DE_TABELA.sub("", texto)
    texto = _LINHA_HORIZONTAL.sub("", texto)
    texto = _TITULO.sub("", texto)
    texto = _CITACAO.sub("", texto)
    texto = _MARCADOR_DE_LISTA.sub("", texto)
    linhas = []
    for linha in texto.splitlines():
        if "|" in linha:
            celulas = [c.strip() for c in linha.strip().strip("|").split("|")]
            linha = ", ".join(c for c in celulas if c)
        linhas.append(linha.strip())
    return "\n".join(linhas)


def dividir_em_frases(texto: str, limite: int = LIMITE_PADRAO) -> list[str]:
    """Divide o texto já limpo em frases; frase maior que o limite é partida na pausa mais próxima antes dele."""
    if limite < 20:
        raise ValueError("limite pequeno demais para frases faladas")
    frases: list[str] = []
    for paragrafo in re.split(r"\n+", texto):
        for frase in _FIM_DE_FRASE.split(paragrafo.strip()):
            frase = re.sub(r"\s+", " ", frase).strip()
            if not _tem_conteudo(frase):
                continue
            frases.extend(_partir(frase, limite))
    return frases


def preparar_para_fala(texto: str, limite: int = LIMITE_PADRAO) -> list[str]:
    return dividir_em_frases(limpar_marcacao(texto), limite)


def _tem_conteudo(frase: str) -> bool:
    return any(c.isalnum() for c in frase)


def _partir(frase: str, limite: int) -> list[str]:
    pedacos: list[str] = []
    while len(frase) > limite:
        corte = _ponto_de_corte(frase, limite)
        pedaco, frase = frase[:corte].strip(), frase[corte:].strip()
        if _tem_conteudo(pedaco):
            pedacos.append(pedaco)
    if _tem_conteudo(frase):
        pedacos.append(frase)
    return pedacos


def _ponto_de_corte(frase: str, limite: int) -> int:
    janela = frase[: limite + 1]
    minimo = limite // 3  # não deixa sobrar um pedaço minúsculo no começo
    for pausa in _PAUSAS:
        cortes = [m.end() for m in pausa.finditer(janela) if m.end() > minimo]
        if cortes:
            return cortes[-1]
    return limite  # palavra sem espaço maior que o limite: corta seco
