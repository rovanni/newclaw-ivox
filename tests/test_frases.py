import unittest

from newclaw_ivox.frases import LIMITE_PADRAO, dividir_em_frases, limpar_marcacao, preparar_para_fala


class TestLimpeza(unittest.TestCase):
    def test_enfase_titulo_lista_link(self):
        md = "# Resumo\n\n**Pronto!** O arquivo *novo* está em [relatorio](http://x/y).\n- item um\n2. item dois\n> nota"
        limpo = limpar_marcacao(md)
        for sinal in ("#", "**", "*", "[", "](", "- ", "2. ", "> "):
            self.assertNotIn(sinal, limpo)
        self.assertIn("Pronto! O arquivo novo está em relatorio.", limpo)
        self.assertIn("item um", limpo)
        self.assertIn("nota", limpo)

    def test_codigo(self):
        md = "Rode isto:\n```bash\nnpm run build\n```\nE use `npm test` depois."
        limpo = limpar_marcacao(md)
        self.assertNotIn("npm run build", limpo)
        self.assertNotIn("`", limpo)
        self.assertIn("E use npm test depois.", limpo)
        self.assertNotIn("```", limpar_marcacao("início ```sem fechar"))

    def test_tabela(self):
        md = "| Nome | Valor |\n|---|---:|\n| a | 1 |"
        self.assertEqual(limpar_marcacao(md), "Nome, Valor\n\na, 1")

    def test_preserva_texto_comum(self):
        texto = "O valor é 3.5 e o site é www.exemplo.com; nada_de_sublinhado some, nem 2*3."
        self.assertEqual(limpar_marcacao(texto), texto)


# Sinais que só existem para desenhar emoji: seletores de variação, junção (ZWJ), tecla (keycap), tons de pele e bandeiras.
_COMPONENTES_DE_EMOJI = {"︎", "️", "‍", "⃣", *map(chr, range(0x1F3FB, 0x1F400)), *map(chr, range(0x1F1E6, 0x1F200))}


class TestEmoji(unittest.TestCase):
    """ADR-048 (NewClaw), problema (a): o sintetizador não pode receber emoji; palavra, número, unidade e URL ficam."""

    def _sem_emoji(self, frases: list[str], emojis: str) -> None:
        falado = " ".join(frases)
        for c in set(emojis) | _COMPONENTES_DE_EMOJI:
            self.assertNotIn(c, falado, f"U+{ord(c):04X} chegou à fala: {falado!r}")

    def test_previsao_do_tempo(self):
        # O formato medido em 01/12/2026: a ferramenta `weather` devolve emojis e o modelo os copia.
        texto = (
            "☀️ **Previsão para amanhã em Cornélio Procópio**\n\n- 🌡️ Máxima: 31°C | Mínima: 19°C\n"
            "- 🌧️ Chuva: 10% de chance\n- 💨 Vento: 12 km/h\n\nDia ensolarado, sem chuva! 😊"
        )
        frases = preparar_para_fala(texto)
        self._sem_emoji(frases, "☀🌡🌧💨😊")
        self.assertEqual(
            frases,
            [
                "Previsão para amanhã em Cornélio Procópio",
                "Máxima: 31°C, Mínima: 19°C",
                "Chuva: 10% de chance",
                "Vento: 12 km/h",
                "Dia ensolarado, sem chuva!",
            ],
        )

    def test_sequencias_compostas(self):
        casos = {
            "1️⃣ Abra o aplicativo.": "1 Abra o aplicativo.",
            "O Brasil 🇧🇷 venceu.": "O Brasil venceu.",
            "👩‍💻 Programadora de plantão.": "Programadora de plantão.",
            "👍🏽 Feito.": "Feito.",
            "Pronto ✅ e conferido ✔️.": "Pronto e conferido.",
        }
        for entrada, esperado in casos.items():
            with self.subTest(entrada=entrada):
                frases = preparar_para_fala(entrada)
                self._sem_emoji(frases, "👩💻👍✅✔")
                self.assertEqual(" ".join(frases), esperado)

    def test_emoji_colado_nao_junta_palavras(self):
        self.assertEqual(preparar_para_fala("Sol☀️forte hoje."), ["Sol forte hoje."])

    def test_url_numero_e_sinais_comuns_ficam(self):
        texto = "Veja https://exemplo.com/a_b?x=1 agora ✅. Ligue 190, ramal #12*3, e pague R$ 10,50 (5%)."
        falado = " ".join(preparar_para_fala(texto))
        for trecho in ("https://exemplo.com/a_b?x=1", "190", "#12*3", "R$ 10,50", "(5%)"):
            self.assertIn(trecho, falado)
        self.assertNotIn("✅", falado)

    def test_so_emoji_nao_vira_frase(self):
        self.assertEqual(preparar_para_fala("👍 🎉"), [])


class TestDivisao(unittest.TestCase):
    def test_frases_por_pontuacao(self):
        self.assertEqual(
            dividir_em_frases("Oi. Tudo bem? Sim!  Ótimo… Fim"),
            ["Oi.", "Tudo bem?", "Sim!", "Ótimo…", "Fim"],
        )

    def test_numero_e_endereco_nao_partem(self):
        self.assertEqual(dividir_em_frases("Custa 3.5 reais em www.x.com hoje."), ["Custa 3.5 reais em www.x.com hoje."])

    def test_quebra_de_linha_separa(self):
        self.assertEqual(dividir_em_frases("primeira linha\nsegunda linha"), ["primeira linha", "segunda linha"])

    def test_descarta_pedacos_sem_conteudo(self):
        self.assertEqual(dividir_em_frases("... \n --- \n ok."), ["ok."])
        self.assertEqual(dividir_em_frases(""), [])

    def test_frase_longa_parte_na_pausa(self):
        frase = ("Esta é uma frase bem comprida, com várias partes separadas por vírgulas, que passa do limite; "
                 "depois dela vem mais texto para o motor de voz dizer sem travar o sintetizador do usuário.")
        pedacos = dividir_em_frases(frase, limite=80)
        self.assertGreater(len(pedacos), 1)
        self.assertTrue(all(len(p) <= 80 for p in pedacos), pedacos)
        self.assertEqual(" ".join(pedacos), frase)
        self.assertTrue(pedacos[0].endswith(","), pedacos)

    def test_palavra_gigante_corta_seco(self):
        pedacos = dividir_em_frases("x" * 100, limite=40)
        self.assertEqual([len(p) for p in pedacos], [40, 40, 20])

    def test_limite_padrao_respeitado(self):
        texto = " ".join(["Palavra"] * 200) + "."
        self.assertTrue(all(len(p) <= LIMITE_PADRAO for p in dividir_em_frases(texto)))

    def test_limite_minimo(self):
        with self.assertRaises(ValueError):
            dividir_em_frases("a", limite=5)

    def test_preparar_para_fala(self):
        self.assertEqual(
            preparar_para_fala("## Feito\n**Criei** o arquivo. Quer *mais* algo?"),
            ["Feito", "Criei o arquivo.", "Quer mais algo?"],
        )


if __name__ == "__main__":
    unittest.main()
