/* FootGW — página de fontes: números, notícias por fonte, estado de cada fonte e critérios. */
(function () {
    'use strict';

    const FG = window.FootGW;
    const D = window.FOOTGW;
    const main = document.getElementById('conteudo');
    if (!FG || !main) return;

    if (!D || !D.fontes) {
        main.innerHTML = '<div class="vazio-caixa"><h2>A procurar as fontes</h2><p>O site está a contactar as fontes. Recarregue a página dentro de um minuto.</p></div>';
        return;
    }

    const fontes = Object.entries(D.fontes).map(([id, f]) => ({ id, ...f }));
    const totalNoticias = D.itens.length;
    const fontesAtivas = fontes.filter((f) => f.ok).length;
    const gbNoticias = D.itens.filter((i) => i.gb).length;
    const traduzidas = D.itens.filter((i) => i.traduzido).length;
    const maximo = Math.max(1, ...fontes.map((f) => f.total));

    const CRITERIOS = [
        { titulo: 'Não fica só nas fontes iniciais', texto: 'Além de Nô Pintcha, RTP, Notícias ao Minuto, RFI, BBC e ESPN, o site lê feeds públicos de outros meios. Cada notícia indica quem a publicou.' },
        { titulo: 'Prioridade à Guiné-Bissau', texto: 'As notícias sobre a seleção, os clubes e a federação guineenses ficam identificadas e têm separador próprio.' },
        { titulo: 'Só futebol', texto: 'Em fontes com vários temas, só entram notícias com termos de futebol.' },
        { titulo: 'Tradução transparente', texto: 'Notícias em inglês ou espanhol são traduzidas para português. O título e o texto originais ficam visíveis em cada notícia.' },
    ];

    const linhaFonte = (f) => {
        const percentagem = Math.round((f.total / maximo) * 100);
        return `
        <div class="barra-linha">
            <strong title="${FG.esc(f.nome)}">${FG.esc(f.nome)}</strong>
            <div class="barra-trilho" role="img" aria-label="${FG.esc(f.nome)}: ${f.total} notícias">
                <div class="barra-valor" data-largura="${percentagem}"></div>
            </div>
            <output>${f.total}</output>
        </div>`;
    };

    const itemFonte = (f) => {
        const estado = !f.ok ? ['erro', 'Indisponível'] : (f.erro ? ['aviso', 'Parcial'] : ['ok', 'Atualizada']);
        return `
        <article class="fonte-item">
            <div>
                <h3>${FG.esc(f.nome)}</h3>
                <p>${FG.esc(f.descricao)}</p>
            </div>
            <div>
                <p class="estado estado-${estado[0]}">${estado[1]}</p>
                ${f.erro ? `<p class="erro-texto">Motivo: ${FG.esc(f.erro)}</p>` : ''}
            </div>
            <dl class="dados-fonte">
                <div><dt>Idioma</dt><dd>${f.idioma === 'pt' ? 'Português' : FG.esc(FG.nomeIdioma(f.idioma).replace(/^./, (c) => c.toUpperCase()) + ' (traduzido)')}</dd></div>
                <div><dt>Notícias</dt><dd>${f.total}</dd></div>
                <div><dt>Último sucesso</dt><dd>${f.ultimo_sucesso ? FG.esc(FG.tempoRelativo(f.ultimo_sucesso)) : '—'}</dd></div>
                <div><dt>Site</dt><dd><a href="${FG.linkSeguro(f.site)}" target="_blank" rel="noopener noreferrer">Abrir ↗</a></dd></div>
            </dl>
        </article>`;
    };

    main.innerHTML = `
    <header class="cabecalho-pagina">
        <p class="kicker"><span class="kicker-fonte">Transparência</span></p>
        <h1>Fontes de notícias</h1>
        <p class="dek">Cada notícia vem de uma fonte identificada. Além das redações iniciais, o site procura outros meios com feed público.</p>
        <p class="linha-meta"><a href="editorial.html">Estatuto editorial</a></p>
        <div class="numeros">
            <div class="numero"><strong data-contar="${fontes.length}">${fontes.length}</strong><span>fontes</span></div>
            <div class="numero"><strong data-contar="${fontesAtivas}">${fontesAtivas}</strong><span>a funcionar</span></div>
            <div class="numero"><strong data-contar="${totalNoticias}">${totalNoticias}</strong><span>notícias</span></div>
            <div class="numero"><strong data-contar="${gbNoticias}">${gbNoticias}</strong><span>da Guiné-Bissau</span></div>
        </div>
    </header>

    <section class="secao" aria-labelledby="titulo-grafico">
        <div class="cabecalho-secao">
            <h2 id="titulo-grafico">Notícias por fonte</h2>
            <p>Atualizado ${FG.esc(FG.tempoRelativo(D.atualizado_em))} · ${traduzidas} traduzidas</p>
        </div>
        <div class="barras">${fontes.map(linhaFonte).join('')}</div>
    </section>

    <section class="secao" aria-labelledby="titulo-estado">
        <div class="cabecalho-secao">
            <h2 id="titulo-estado">Estado das fontes</h2>
        </div>
        <div class="lista-fontes">${fontes.map(itemFonte).join('')}</div>
    </section>

    <section class="secao" aria-labelledby="titulo-criterios">
        <div class="cabecalho-secao">
            <h2 id="titulo-criterios">Critérios de seleção</h2>
        </div>
        <div class="criterios">
            ${CRITERIOS.map((c, k) => `
            <article class="criterio">
                <p class="criterio-numero">${String(k + 1).padStart(2, '0')}</p>
                <h3>${FG.esc(c.titulo)}</h3>
                <p>${FG.esc(c.texto)}</p>
            </article>`).join('')}
        </div>
    </section>`;

    // ---------- animações (respeitam "movimento reduzido") ----------

    const reduzir = FG.reduzirMovimento();

    function contar(el) {
        const alvo = Number(el.dataset.contar) || 0;
        if (reduzir || alvo === 0) {
            el.textContent = String(alvo);
            return;
        }
        const duracao = 900;
        let inicio = null;
        const passo = (t) => {
            if (inicio === null) inicio = t;
            const p = Math.min(1, (t - inicio) / duracao);
            const suavizado = 1 - Math.pow(1 - p, 3);
            el.textContent = String(Math.round(alvo * suavizado));
            if (p < 1) requestAnimationFrame(passo);
        };
        requestAnimationFrame(passo);
    }

    document.querySelectorAll('[data-contar]').forEach((el) => {
        el.textContent = '0';
        contar(el);
    });

    // As barras crescem depois de a página ser desenhada, para a transição funcionar.
    requestAnimationFrame(() => {
        requestAnimationFrame(() => {
            document.querySelectorAll('.barra-valor').forEach((barra) => {
                barra.style.width = `${barra.dataset.largura}%`;
            });
        });
    });
})();
