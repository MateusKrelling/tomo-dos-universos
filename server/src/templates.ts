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
