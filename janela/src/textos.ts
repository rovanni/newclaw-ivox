/** Textos derivados do quadro da conversa, puros para serem testados. */
import type { Quadro } from './conversa';
import type { Etapa, ResultadoDaTarefa } from './turnos';

/** Contrato v2: a marca de cada estado de etapa na lista do trabalho em andamento. */
export const MARCA_DA_ETAPA: Record<Etapa['state'], string> = {
  pendente: '○', executando: '◐', concluida: '✓', pulada: '–', falhou: '✕',
};

/**
 * Contrato v2: o selo da resposta quando a tarefa não terminou inteira. Concluída inteira não ganha selo (é o normal). O
 * estado é o que o NewClaw decidiu; a janela só o mostra.
 */
export function seloDoResultado(r: ResultadoDaTarefa | undefined): string | null {
  if (!r) return null;
  const contagem = r.steps.total > 0 ? ` (${r.steps.done} de ${r.steps.total} etapas)` : '';
  switch (r.state) {
    case 'concluido': return null;
    case 'parcial': return `Concluída em parte${contagem}`;
    case 'falhou': return `Não concluída${contagem}`;
    case 'cancelado': return `Cancelada${contagem}`;
  }
}

/** O balão do mascote: o que ele mostra agora. `null` é balão fechado (nada a dizer). */
export interface BalaoDoMascote {
  tipo: 'voce' | 'fala' | 'trabalho' | 'aprovacao' | 'erro';
  texto: string;
}

/**
 * Decide o balão a partir do quadro, sem texto novo: tudo vem do que a janela já sabe (a legenda da pessoa, a frase em
 * curso, o progresso do NewClaw, a ação que espera aprovação, o motivo do erro). O mascote não inventa fala (ADR-043).
 * Pronto e fila ficam sem balão: o personagem já mostra o estado.
 */
export function balaoDoMascote(q: Quadro | null): BalaoDoMascote | null {
  if (!q) return null;
  switch (q.estado) {
    case 'erro': return { tipo: 'erro', texto: q.fatos.erro ?? 'Erro' };
    case 'aprovacao': return { tipo: 'aprovacao', texto: q.aprovacoes[0]?.detail || q.aprovacoes[0]?.tool || 'Uma ação espera a sua aprovação' };
    case 'ouvindo': return q.legenda ? { tipo: 'voce', texto: q.legenda } : null;
    case 'falando': {
      const frase = q.fala?.fraseAtual ?? q.fala?.texto ?? '';
      return frase ? { tipo: 'fala', texto: frase } : null;
    }
    case 'pensando': return { tipo: 'trabalho', texto: detalhe(q) };  // o mesmo texto da linha de detalhe da janela completa
    default: return null;
  }
}

/** A linha de detalhe embaixo do centro: o que está acontecendo, em palavras. */
export function detalhe(q: Quadro): string {
  switch (q.estado) {
    case 'ouvindo': return 'Você está falando';
    case 'fila': return 'O NewClaw recebeu o pedido e vai começar';
    case 'pensando': return q.progresso ?? (q.fatos.aguardandoFala ? 'Preparando a fala da resposta' : 'O NewClaw está trabalhando');
    case 'falando': return 'O NewClaw está respondendo';
    case 'aprovacao': return 'Aguardando você aprovar ou recusar uma ação';
    case 'erro': return q.fatos.erro ?? 'Erro';
    default: return 'Pronto';
  }
}

export function tempoDecorrido(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/**
 * Divide a resposta em três partes para destacar a frase que o motor está falando. O motor fala o texto já limpo
 * (sem marcação); quando a frase não aparece igual no original, não há destaque — melhor que destacar o trecho errado.
 */
export function partesDaFala(texto: string, fraseAtual: string | null): [string, string, string] {
  if (!fraseAtual) return [texto, '', ''];
  const i = texto.indexOf(fraseAtual.trim());
  if (i < 0) return [texto, '', ''];
  const fim = i + fraseAtual.trim().length;
  return [texto.slice(0, i), texto.slice(i, fim), texto.slice(fim)];
}

export function hora(ms: number): string {
  return new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
