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

    function outraNoticia(outra, rotulo) {
        return `
        <a class="leitura-outra" href="noticia.html?id=${encodeURIComponent(outra.id)}">
            <small>${rotulo}</small>
            <span>${FG.esc(outra.titulo)}</span>
        </a>`;
    }

    const idioma = item.idioma === 'pt' ? 'Português' : 'Inglês';
    const foto = item.imagem ? `
        <figure class="leitura-foto">
            <div class="midia">${FG.media(item)}</div>
            <figcaption>Imagem publicada por ${FG.esc(item.fonte_nome)}</figcaption>
        </figure>` : '';

    main.innerHTML = `
    <article class="leitura">
        <header class="leitura-cabeca">
            <nav class="migalhas" aria-label="Caminho">
                <a href="index.html">Início</a><span aria-hidden="true">/</span><a href="${ancora}">${seccao}</a>
            </nav>
            <div class="leitura-marca" aria-hidden="true"></div>
            <p class="kicker"><span class="kicker-fonte">${FG.esc(item.fonte_nome)}</span>${FG.etiquetas(item)}</p>
            <h1 class="leitura-titulo">${FG.esc(item.titulo)}</h1>
            ${item.resumo ? `<p class="leitura-lead">${FG.esc(item.resumo)}</p>` : ''}
            <div class="leitura-barra">
                <p class="leitura-assinatura">
                    <strong>${FG.esc(item.fonte_nome)}</strong>
                    <time datetime="${FG.isoData(item.data)}">${FG.esc(FG.dataCompleta(item.data))}</time>
                    ${item.autor ? `<span>${FG.esc(item.autor)}</span>` : ''}
                    ${item.categoria ? `<span>${FG.esc(item.categoria)}</span>` : ''}
                </p>
                <div class="leitura-acoes">
                    <div class="grupo-botoes" role="group" aria-label="Tamanho do texto">
                        <button class="botao-fantasma" type="button" data-escala="-0.1" aria-label="Diminuir texto">A−</button>
                        <button class="botao-fantasma" type="button" data-escala="0.1" aria-label="Aumentar texto">A+</button>
                    </div>
                    <button class="botao-fantasma${guardada ? ' ativo' : ''}" type="button" data-acao="guardar" data-id="${FG.esc(item.id)}" aria-pressed="${guardada}">${FG.icone('coracao', 'ico-coracao')}<span>${guardada ? 'Guardada' : 'Guardar'}</span></button>
                    <button class="botao-fantasma" type="button" data-acao="partilhar" data-id="${FG.esc(item.id)}">${FG.icone('partilhar')}<span>Partilhar</span></button>
                    <button class="botao-fantasma" type="button" data-acao="copiar" data-id="${FG.esc(item.id)}">${FG.icone('copiar')}<span>Copiar</span></button>
                </div>
            </div>
        </header>

        <div class="leitura-miolo">
            <div class="leitura-coluna">
                ${foto}

                ${mostrarOriginal ? `
                <div class="original-bloco">
                    <p class="original-rotulo">Texto original, em ${FG.nomeIdioma(item.idioma)}</p>
                    <p class="original-titulo">${FG.esc(item.titulo_original)}</p>
                    ${item.resumo_original ? `<p>${FG.esc(item.resumo_original)}</p>` : ''}
                </div>` : ''}

                <div class="leitura-continuar">
                    <p class="leitura-rotulo">Notícia completa</p>
                    <h2>Continuar em ${FG.esc(item.fonte_nome)}</h2>
                    <p>${item.resumo ? 'O texto acima é o resumo do feed.' : 'Esta fonte não enviou resumo.'} O artigo integral pertence a ${FG.esc(item.fonte_nome)}.${item.traduzido ? ' A tradução automática pode conter erros.' : ''} <a href="aviso.html">Quem publica</a></p>
                    <a class="botao primario" href="${FG.linkSeguro(item.link)}" target="_blank" rel="noopener noreferrer nofollow">Ler em ${FG.esc(item.fonte_nome)} ${FG.icone('externo')}</a>
                </div>

                ${(maisRecente || maisAntiga) ? `
                <nav class="leitura-seguir" aria-label="Outras notícias da mesma secção">
                    ${maisRecente ? outraNoticia(maisRecente, 'Mais recente') : ''}
                    ${maisAntiga ? outraNoticia(maisAntiga, 'Mais antiga') : ''}
                </nav>` : ''}
            </div>

            <aside class="leitura-lado" aria-label="Sobre a fonte">
                <p class="leitura-rotulo">A fonte</p>
                <p class="fonte-nome">${FG.esc(item.fonte_nome)}</p>
                ${fonte.descricao ? `<p>${FG.esc(fonte.descricao)}</p>` : ''}
                <dl class="dados-lateral">
                    <div><dt>Publicada</dt><dd>${FG.esc(FG.dataCompleta(item.data))}</dd></div>
                    <div><dt>Idioma</dt><dd>${idioma}</dd></div>
                    <div><dt>Secção</dt><dd>${seccao}</dd></div>
                </dl>
                ${fonte.site ? `<a class="leitura-site" href="${FG.linkSeguro(fonte.site)}" target="_blank" rel="noopener noreferrer">Visitar o site ${FG.icone('externo')}</a>` : ''}
            </aside>
        </div>

        ${relacionadas.length ? `
        <section class="leitura-mais" aria-labelledby="relacionadas">
            <div class="cabecalho-secao">
                <h2 id="relacionadas">${item.gb ? 'Mais da Guiné-Bissau' : 'Mais nesta secção'}</h2>
                <a class="botao" href="${ancora}">Ver todas</a>
            </div>
            <div class="grelha">${relacionadas.map((i) => FG.cartao(i)).join('')}</div>
        </section>` : ''}
    </article>`;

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
