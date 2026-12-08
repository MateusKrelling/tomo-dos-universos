import { NoteTemplate } from './types.js';

export const NOTE_TEMPLATES: NoteTemplate[] = [
  {
    id: 'blank',
    name: 'Em Branco',
    description: 'Documento livre em Markdown sem metadados',
    defaultFolder: '',
    content: (title: string) => `# ${title}\n\n`,
  },
  {
    id: 'character',
    name: 'Personagem/NPC',
    description: 'Ficha de personagem, motivações, aparência e relações',
    defaultFolder: 'Personagens',
    content: (title: string) => `---
tipo: Personagem/NPC
status: Ativo
faccao: ""
local: ""
tags: [personagem]
---

# ${title}

Resumo breve do papel deste personagem no universo.

## Aparência e Presença
- Traços marcantes:
- Voz / Maneirismos:

## Motivações e Segredos
- Objetivo principal:
- Segredo:

## Relações
- 
`,
  },
  {
    id: 'location',
    name: 'Local',
    description: 'Cidade, região, masmorra ou ponto de interesse',
    defaultFolder: 'Locais',
    content: (title: string) => `---
tipo: Local
status: Habitado
regiao: ""
tags: [local]
---

# ${title}

Descrição geral e atmosfera do local.

## Pontos de Interesse
- 

## Habitantes e Facções
- 

## Rumores e Ganchos
- 
`,
  },
  {
    id: 'faction',
    name: 'Facção',
    description: 'Organização, guilda, ordem ou grupo político',
    defaultFolder: 'Facções',
    content: (title: string) => `---
tipo: Facção
status: Ativa
sede: ""
tags: [faccao]
---

# ${title}

Propósito, ideologia e influência da facção.

## Liderança e Membros Notáveis
- 

## Recursos e Território
- 

## Aliados e Rivais
- 
`,
  },
  {
    id: 'story',
    name: 'História/Capítulo',
    description: 'Narrativa, conto, prólogo ou capítulo literário',
    defaultFolder: 'Histórias',
    content: (title: string) => `---
tipo: História/Capítulo
status: Rascunho
tags: [historia]
---

# ${title}

`,
  },
  {
    id: 'session',
    name: 'Sessão',
    description: 'Registro de sessão de RPG, eventos e ganchos',
    defaultFolder: 'Sessões',
    content: (title: string) => `---
tipo: Sessão
status: Planejada
numero: 1
tags: [sessao, campanha]
---

# ${title}

## Resumo
O que aconteceu nesta sessão.

## Cenas e Eventos Principais
1. 

## NPCs e Locais Envolvidos
- 

## Ganchos para a Próxima Sessão
- 
`,
  },
  {
    id: 'rule',
    name: 'Regra/Sistema',
    description: 'Mecânica, regra da casa, magia ou sistema do cenário',
    defaultFolder: 'Regras',
    content: (title: string) => `---
tipo: Regra/Sistema
status: Rascunho
tags: [regras, sistema]
---

# ${title}

## Visão Geral
Como esta regra funciona no universo.

## Mecânica
- 

## Exemplos
- 
`,
  },
];

export function getTemplateById(id?: string): NoteTemplate {
  return NOTE_TEMPLATES.find((t) => t.id === id) ?? NOTE_TEMPLATES[0];
}

export function buildFrontmatterHeader(templateId: string, extraTags: string[] = []): string {
  const tpl = getTemplateById(templateId);
  const sample = tpl.content('Título');
  const cleanExtra = extraTags.map((t) => t.trim().replace(/^#/, '')).filter(Boolean);

  if (sample.startsWith('---\n')) {
    const endIdx = sample.indexOf('\n---', 3);
    if (endIdx !== -1) {
      let fmBlock = sample.slice(0, endIdx + 4);
      if (cleanExtra.length > 0) {
        const tagsMatch = fmBlock.match(/tags:\s*\[([^\]]*)\]/);
        if (tagsMatch) {
          const existing = tagsMatch[1]
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const merged = Array.from(new Set([...existing, ...cleanExtra]));
          fmBlock = fmBlock.replace(/tags:\s*\[[^\]]*\]/, `tags: [${merged.join(', ')}]`);
        } else {
          fmBlock = fmBlock.replace(/\n---$/, `\ntags: [${cleanExtra.join(', ')}]\n---`);
        }
      }
      return `${fmBlock}\n\n`;
    }
  }

  if (cleanExtra.length > 0) {
    return `---\ntags: [${cleanExtra.join(', ')}]\n---\n\n`;
  }
  return '';
}
