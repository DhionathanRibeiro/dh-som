# DH Som

Mesa de som para Windows: volume de cada app e troca rápida da saída de áudio.

## O que faz
- Volume separado para cada programa que está tocando som.
- Escolhe a saída de cada app (ex.: jogo no headset, música na caixa).
- Troca a saída padrão com atalho global (`Shift+Num+` / `Shift+Num−`, configurável no menu ⋯).
- **Ilha no topo da tela**: leve o mouse à borda de cima para ver a música tocando, o volume geral e o volume por app.
- Fica na bandeja e pode iniciar com o Windows.

## Instalar
Baixe `Instalar DH Som.exe` em **Releases** e abra. O Windows pode mostrar "O Windows protegeu o computador" (o app não tem assinatura digital paga): clique em **Mais informações › Executar assim mesmo**.

## Rodar pelo código
Precisa do [Node.js](https://nodejs.org). O áudio é controlado por um ajudante em C# (`native/`), compilado com o .NET Framework que já vem no Windows.
```
npm install
npm run audio      # compila o ajudante de áudio (native\dh-som-audio.exe)
npm start          # abre o app
npm run dist       # gera o instalador em dist\
```

## Licença: gratuito, proibida a venda

O DH Som foi criado por **Dhionathan Ribeiro** para ajudar as pessoas a ter uma internet e um computador melhores.
É gratuito e de código aberto: qualquer pessoa pode baixar, usar, estudar, modificar e compartilhar de graça.

**Este produto não pode ser vendido.** O autor não autoriza a venda em nenhum momento: nem do DH Som, nem de versões modificadas, nem de produtos ou serviços pagos baseados nele. Quem modificar deve manter o aviso de autoria e usar outro nome e outro ícone.

Texto completo em [LICENSE](LICENSE) (MIT + Commons Clause).

© 2026 Dhionathan Ribeiro
