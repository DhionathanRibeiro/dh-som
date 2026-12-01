<p align="center"><img src="docs/capa.png" alt="DH Som"></p>

<p align="center">
  <a href="../../releases/latest"><b>⬇ Baixar a última versão</b></a> ·
  <a href="#como-instalar">Como instalar</a> ·
  <a href="#como-usar">Como usar</a> ·
  <a href="#licença-gratuito-proibida-a-venda">Licença</a>
</p>

# DH Som

O volume de cada app, a saída de cada app e a música tocando, numa tela só.

<p align="center"><img src="docs/destaque-1.png" alt="Cada app no seu volume e na sua saída"></p>
<p align="center"><img src="docs/destaque-2.png" alt="A ilha no topo da tela"></p>

## Funções

<p align="center"><img src="docs/funcoes.png" alt="Funções do DH Som"></p>

- **Volume por app:** Spotify alto, Discord baixo, notificações no mudo. Cada um no seu nível.
- **Saída por app:** Mande cada programa para um fone, caixa, monitor ou headset diferente.
- **Troca rápida:** Shift + Num+ e Shift + Num− trocam a saída padrão de qualquer lugar.
- **Tocando agora:** Capa, nome e controles da música do Spotify, YouTube e outros.
- **Ilha no topo:** Um mini player escondido na borda de cima da tela.
- **Leve:** Fica na bandeja e abre junto com o Windows.

## Como instalar

<p align="center"><img src="docs/instalar.png" alt="Como instalar"></p>

1. **Baixe:** Em **Releases**, baixe **Instalar DH Som.exe**.
2. **Abra:** Se o Windows avisar, clique em **Mais informações › Executar assim mesmo**.
3. **Use:** Pronto. **Shift + Num±** troca a saída; a ilha fica na borda de cima.

O Windows pode mostrar "O Windows protegeu o computador" porque o app não tem assinatura digital paga. É normal: clique em **Mais informações › Executar assim mesmo**.

## Como usar

- Abra pelo atalho ou pelo ícone na bandeja.
- Em **Saídas**, clique num fone ou caixa para mandar o som do PC para ele.
- Em **Apps**, arraste a barra para mudar o volume de cada programa e use o botão de saída para mandar aquele app para outro aparelho.
- **Shift + Num+** / **Shift + Num−** trocam a saída de qualquer lugar (dá para mudar no menu ⋯).
- Leve o mouse até a borda de cima da tela para abrir a **ilha**.

## Rodar pelo código
Precisa do [Node.js](https://nodejs.org). O áudio é controlado por um ajudante em C# (`native/`), compilado com o .NET Framework que já vem no Windows.
```
npm install
npm run audio      # compila o ajudante de áudio (native\dh-som-audio.exe)
npm start          # abre o app
npm run dist       # gera o instalador em dist\
```

## Licença: gratuito, proibida a venda

O DH Som foi criado por **[Dhionathan Ribeiro](https://dhribeiro.me)** para ajudar a deixar a tecnologia mais acessível e democrática para todo mundo.
É gratuito e de código aberto: qualquer pessoa pode baixar, usar, estudar, modificar e compartilhar de graça.

**Este produto não pode ser vendido.** O autor não autoriza a venda em nenhum momento: nem do DH Som, nem de versões modificadas, nem de produtos ou serviços pagos baseados nele. Quem modificar deve manter o aviso de autoria e usar outro nome e outro ícone.

Texto completo em [LICENSE](LICENSE) (MIT + Commons Clause).

© 2026 Dhionathan Ribeiro
