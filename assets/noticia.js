/* FootGW — página da notícia: artigo, texto original quando há tradução, tamanho do texto e navegação. */
(function () {
    'use strict';

    const FG = window.FootGW;
    const D = window.FOOTGW;
    const main = document.getElementById('conteudo');
    if (!FG || !main) return;

    if (!D || !Array.isArray(D.itens)) {
        main.innerHTML = '<div class="vazio-caixa"><h2>A procurar as notícias</h2><p>O site está a contactar as fontes. Recarregue a página dentro de um minuto.</p></div>';
        return;
    }

    const id = new URLSearchParams(window.location.search).get('id') || '';
    const item = FG.itemPorId(id);

    if (!item) {
        document.title = 'Notícia não encontrada · FootGW';
        main.innerHTML = `
        <div class="vazio-caixa">
            ${FG.bandeira()}
            <h1>Notícia não encontrada</h1>
            <p>Esta notícia já não está no FootGW. As peças com mais de dois meses saem do site.</p>
            <a class="botao primario" href="index.html">Voltar às notícias</a>
        </div>`;
        return;
    }

    // Notícias da mesma secção, por ordem (a mais recente primeiro).
    const mesmaSeccao = D.itens.filter((i) => i.gb === item.gb).sort((a, b) => b.data - a.data);
    const posicao = mesmaSeccao.findIndex((i) => i.id === item.id);
    const maisRecente = posicao > 0 ? mesmaSeccao[posicao - 1] : null;
    const maisAntiga = posicao >= 0 && posicao < mesmaSeccao.length - 1 ? mesmaSeccao[posicao + 1] : null;
    const relacionadas = mesmaSeccao.filter((i) => i.id !== item.id).slice(0, 3);
    const fonte = (D.fontes || {})[item.fonte_id] || {};
    const seccao = item.gb ? 'Guiné-Bissau' : 'Internacional';
    const ancora = item.gb ? 'guine-bissau.html' : 'internacional.html';
    const guardada = FG.guardadas.tem(item.id);
    const mostrarOriginal = item.traduzido && (item.titulo_original !== item.titulo || item.resumo_original);

    FG.lidas.marcar(item.id);
    document.title = `${item.titulo} · FootGW`;
    const descricao = document.querySelector('meta[name="description"]');
    if (descricao) descricao.setAttribute('content', FG.resumoCurto(item.resumo || item.titulo, 155));

    // ---------- tamanho do texto (guardado no navegador) ----------
    const ESCALA_MIN = 0.9;
    const ESCALA_MAX = 1.35;
    let escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, Number(FG.armazenamento.ler('footgw-escala', 1)) || 1));
    const aplicarEscala = () => document.documentElement.style.setProperty('--escala-texto', String(escala));

    function anterior(outra) {
        return `
        <a class="nav-artigo" href="noticia.html?id=${encodeURIComponent(outra.id)}">
            <small>← Mais recente</small>
            <span>${FG.esc(outra.titulo)}</span>
        </a>`;
    }

    function seguinte(outra) {
        return `
        <a class="nav-artigo proxima" href="noticia.html?id=${encodeURIComponent(outra.id)}">
            <small>Mais antiga →</small>
            <span>${FG.esc(outra.titulo)}</span>
        </a>`;
    }

    main.innerHTML = `
    <nav class="migalhas" aria-label="Caminho">
        <a href="index.html">Início</a><span aria-hidden="true">/</span><a href="${ancora}">${seccao}</a>
    </nav>

    <header class="artigo-cabecalho">
        <p class="kicker"><span class="kicker-fonte">${FG.esc(item.fonte_nome)}</span>${FG.etiquetas(item)}</p>
        <h1 class="artigo-titulo">${FG.esc(item.titulo)}</h1>
        <p class="nota-agregador">Resumo de ${FG.esc(item.fonte_nome)}. O FootGW reúne o excerto do feed e a ligação para o original.${item.traduzido ? ' A tradução automática pode conter erros.' : ''} <a href="aviso.html">Quem publica</a></p>
        ${item.resumo ? `<p class="artigo-dek">${FG.esc(item.resumo)}</p>` : ''}
        <p class="linha-meta artigo-meta">
            <strong>${FG.esc(item.fonte_nome)}</strong>
            <time datetime="${FG.isoData(item.data)}">${FG.esc(FG.dataCompleta(item.data))}</time>
            ${item.autor ? `<span>${FG.esc(item.autor)}</span>` : ''}
            ${item.categoria ? `<span>${FG.esc(item.categoria)}</span>` : ''}
        </p>
    </header>

    ${item.imagem || item.gb ? `
    <figure class="artigo-imagem">
        <div class="midia lider-midia">${FG.media(item)}</div>
    </figure>` : ''}

    <div class="layout-artigo">
        <article class="corpo-artigo">
            <div class="ferramentas-leitura">
                <div class="grupo-botoes" role="group" aria-label="Tamanho do texto">
                    <button class="botao-fantasma" type="button" data-escala="-0.1" aria-label="Diminuir texto">A−</button>
                    <button class="botao-fantasma" type="button" data-escala="0.1" aria-label="Aumentar texto">A+</button>
                </div>
                <div class="grupo-botoes">
                    <button class="botao-fantasma${guardada ? ' ativo' : ''}" type="button" data-acao="guardar" data-id="${FG.esc(item.id)}" aria-pressed="${guardada}">${FG.icone('coracao', 'ico-coracao')}<span>${guardada ? 'Guardada' : 'Guardar'}</span></button>
                    <button class="botao-fantasma" type="button" data-acao="partilhar" data-id="${FG.esc(item.id)}">${FG.icone('partilhar')}<span>Partilhar</span></button>
                    <button class="botao-fantasma" type="button" data-acao="copiar" data-id="${FG.esc(item.id)}">${FG.icone('copiar')}<span>Copiar ligação</span></button>
                </div>
            </div>

            <p class="lead-artigo">${item.resumo ? FG.esc(item.resumo) : 'Esta fonte não disponibiliza resumo para esta notícia.'}</p>

            ${mostrarOriginal ? `
            <div class="original-bloco">
                <p><strong>Traduzido do inglês.</strong> Texto original:</p>
                <p>${FG.esc(item.titulo_original)}</p>
                ${item.resumo_original ? `<p>${FG.esc(item.resumo_original)}</p>` : ''}
            </div>` : ''}

            <div class="cta-fonte">
                <h2>Ler a notícia completa</h2>
                <p>O texto integral pertence a ${FG.esc(item.fonte_nome)}. Aqui mostramos apenas o resumo publicado no feed da fonte.</p>
                <a class="botao primario" href="${FG.linkSeguro(item.link)}" target="_blank" rel="noopener noreferrer nofollow">Ler em ${FG.esc(item.fonte_nome)} ${FG.icone('externo')}</a>
            </div>

            <nav class="navegacao-artigo" aria-label="Outras notícias da mesma secção">
                ${maisRecente ? anterior(maisRecente) : '<span></span>'}
                ${maisAntiga ? seguinte(maisAntiga) : '<span></span>'}
            </nav>
        </article>

        <aside class="lateral-artigo" aria-label="Sobre a fonte">
            <h2>A fonte</h2>
            <p class="fonte-nome">${FG.esc(item.fonte_nome)}</p>
            <p>${FG.esc(fonte.descricao || '')}</p>
            ${fonte.site ? `<a class="link-externo" href="${FG.linkSeguro(fonte.site)}" target="_blank" rel="noopener noreferrer">Visitar o site ${FG.icone('externo')}</a>` : ''}
            <dl class="dados-lateral">
                <div><dt>Publicada</dt><dd>${FG.esc(FG.dataCompleta(item.data))}</dd></div>
                <div><dt>Idioma original</dt><dd>${item.idioma === 'pt' ? 'Português' : 'Inglês'}</dd></div>
                <div><dt>Secção</dt><dd>${seccao}</dd></div>
            </dl>
        </aside>
    </div>

    ${relacionadas.length ? `
    <section class="secao-relacionadas" aria-labelledby="relacionadas">
        <div class="cabecalho-secao">
            <h2 id="relacionadas">${item.gb ? 'Mais da Guiné-Bissau' : 'Mais futebol internacional'}</h2>
            <a class="botao" href="index.html${ancora}">Ver todas</a>
        </div>
        <div class="grelha">${relacionadas.map((i) => FG.cartao(i)).join('')}</div>
    </section>` : ''}`;

    // ---------- botões de tamanho do texto ----------
    aplicarEscala();
    main.querySelectorAll('[data-escala]').forEach((botao) => {
        botao.addEventListener('click', () => {
            const nova = Math.round((escala + Number(botao.dataset.escala)) * 100) / 100;
            escala = Math.min(ESCALA_MAX, Math.max(ESCALA_MIN, nova));
            FG.armazenamento.gravar('footgw-escala', escala);
            aplicarEscala();
        });
    });

    // ---------- barra de progresso de leitura ----------
    const barra = document.createElement('div');
    barra.className = 'progresso';
    barra.setAttribute('aria-hidden', 'true');
    document.body.prepend(barra);

    let agendado = false;
    const atualizarProgresso = () => {
        agendado = false;
        const maximo = document.documentElement.scrollHeight - window.innerHeight;
        const proporcao = maximo > 0 ? Math.min(1, window.scrollY / maximo) : 0;
        barra.style.transform = `scaleX(${proporcao})`;
    };
    window.addEventListener('scroll', () => {
        if (!agendado) {
            agendado = true;
            requestAnimationFrame(atualizarProgresso);
        }
    }, { passive: true });
    window.addEventListener('resize', atualizarProgresso);
    atualizarProgresso();
})();
