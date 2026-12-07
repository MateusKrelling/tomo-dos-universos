# Tomo dos Universos

Aplicação web local inspirada no Obsidian para criar, escrever, gerenciar e conectar arquivos de múltiplos universos criativos e campanhas de RPG — combinando estúdio de escrita multi-abas, Wiki com Infobox YAML e Grafo de Conhecimento.

## Stack
- **TypeScript** de ponta a ponta
- **Backend:** Node.js + Express + `chokidar` + `gray-matter` (sem banco de dados externo — tudo salvo em arquivos `.md` reais em `vault/`)
- **Frontend:** React + Vite + CodeMirror 6 + `react-markdown` + Cytoscape.js

## Como rodar

### 1. Instalar dependências
```bash
npm install
```

### 2. Modo produção (servidor único em `http://localhost:3333`)
```bash
npm run build
npm start
```
Na primeira execução, se a pasta `vault/` ainda não existir, ela será criada automaticamente com uma cópia dos 2 universos de exemplo em `vault-exemplo/` (`Aethelgard` e `Estacao-Nebulosa-9`). A pasta `vault/` está no `.gitignore` para manter seus universos pessoais separados do código.

### 3. Modo desenvolvimento (hot reload)
```bash
npm run dev
```

## Atalhos de Teclado
- `Ctrl+K` — Busca Global Instantânea (título, conteúdo, pasta e `#tags`)
- `Ctrl+\` — Alternar Tela Dividida (Split View)
- `Ctrl+Shift+F` — Modo Foco (oculta barras laterais)
- `[[` no editor — Autocompletar wikilinks do universo atual
- `Ctrl+Click` em `[[Link]]` no editor (ou clique direto no Modo Leitura) — Abre a nota ou cria automaticamente o `.md` se ainda não existir

## Iniciar automaticamente no boot

Antes de instalar o serviço, rode `npm run build` uma vez.

- **Linux (`systemd --user`):**
  ```bash
  chmod +x scripts/install-boot-linux.sh
  ./scripts/install-boot-linux.sh
  ```
- **Windows (PowerShell):**
  ```powershell
  powershell -ExecutionPolicy Bypass -File .\scripts\install-boot-windows.ps1
  ```
- **macOS (`launchd`):**
  ```bash
  chmod +x scripts/install-boot-macos.sh
  ./scripts/install-boot-macos.sh
  ```