/* FootGW — página inicial: capa, "Também em destaque", última hora, pesquisa, filtros e "Ver mais". */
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

    const LOTE = 12;
    const SECOES = ['todas', 'gb', 'int', 'guardadas'];
    const fontes = Object.entries(D.fontes || {}).map(([id, f]) => ({ id, ...f }));
    const idsFontes = new Set(fontes.map((f) => f.id));

    // Notícias por data, mais recentes primeiro. Base de tudo o que aparece nesta página.
    const porData = [...D.itens].sort((a, b) => b.data - a.data);

    const pagina = document.body.dataset.pagina;
    const seccaoFixa = pagina === 'gb' ? 'gb' : (pagina === 'int' ? 'int' : '');
    const universo = seccaoFixa === 'gb'
        ? porData.filter((i) => i.gb)
        : seccaoFixa === 'int'
            ? porData.filter((i) => !i.gb)
            : porData;

    // Capa: as 5 notícias mais recentes com foto (ou as 5 mais recentes, se não houver).
    const lideres = (() => {
        const comFoto = universo.filter((i) => i.imagem).slice(0, 5);
        return comFoto.length ? comFoto : universo.slice(0, 5);
    })();
    const idsLideres = new Set(lideres.map((i) => i.id));
    const listaDestaque = universo.filter((i) => !idsLideres.has(i.id)).slice(0, 5);

    const params = new URLSearchParams(window.location.search);
    const estado = {
        q: params.get('q') || '',
        seccao: SECOES.includes(params.get('seccao')) ? params.get('seccao') : 'todas',
        fonte: idsFontes.has(params.get('fonte')) ? params.get('fonte') : '',
        ordem: params.get('ordem') === 'fonte' ? 'fonte' : 'recentes',
        vista: params.get('vista') === 'lista' ? 'lista' : 'grelha',
        limite: LOTE,
    };
    if (seccaoFixa) estado.seccao = seccaoFixa;
    else if (window.location.hash === '#guine-bissau') estado.seccao = 'gb';
    else if (window.location.hash === '#internacional') estado.seccao = 'int';

    let atual = [];       // notícias filtradas e ordenadas
    let renderizado = 0;  // quantas já estão no ecrã
    let indiceLider = 0;
    let grelha, vazio, mais, resultado, limpar;

    // ---------- estrutura ----------

    function fichaLider(item, opcoes) {
        const ligacao = `noticia.html?id=${encodeURIComponent(item.id)}`;
        const tag = (opcoes && opcoes.titulo) || 'h1';
        const marca = opcoes && opcoes.marca ? `
                <div class="marca-seccao">
                    <h1>${FG.esc(opcoes.marca)}</h1>
                    ${opcoes.dek ? `<p>${FG.esc(opcoes.dek)}</p>` : ''}
                </div>` : '';
        return `
        <div class="lider" aria-live="polite">
            <a class="lider-midia midia" href="${ligacao}" tabindex="-1" aria-hidden="true">${FG.media(item)}</a>
            <div class="lider-conteudo">
                ${marca}
                <div class="lider-texto">
                <p class="kicker"><span class="kicker-fonte">${FG.esc(item.fonte_nome)}</span>${FG.etiquetas(item)}</p>
                <${tag} class="lider-titulo"><a href="${ligacao}">${FG.esc(item.titulo)}</a></${tag}>
                ${item.resumo ? `<p class="dek">${FG.esc(FG.resumoCurto(item.resumo, 220))}</p>` : ''}
                <p class="linha-meta">
                    <strong>${FG.esc(item.fonte_nome)}</strong>
                    <time datetime="${FG.isoData(item.data)}">${FG.esc(FG.dataCompleta(item.data))}</time>
                    ${item.traduzido ? `<span>Traduzido do ${FG.nomeIdioma(item.idioma)}</span>` : ''}
                </p>
                <div class="lider-acoes">
                    <a class="botao primario" href="${ligacao}">Ler notícia</a>
                    <button class="botao-fantasma" type="button" data-acao="ver" data-id="${FG.esc(item.id)}">Resumo rápido</button>
                </div>
                ${controlosLider()}
                </div>
            </div>
        </div>`;
    }

    function controlosLider() {
        const indices = lideres.map((_, k) =>
            `<button type="button" class="indice${k === indiceLider ? ' ativo' : ''}" data-indice="${k}" aria-label="Notícia de capa ${k + 1}"></button>`
        ).join('');
        return `
        <div class="controlos-lider">
            <button type="button" class="seta-lider" data-lider="-1" aria-label="Notícia de capa anterior">${FG.icone('seta_esq')}</button>
            <button type="button" class="seta-lider" data-lider="1" aria-label="Próxima notícia de capa">${FG.icone('seta_dir')}</button>
            <div class="indices">${indices}</div>
        </div>`;
    }

    function opcoesCapa() {
        if (seccaoFixa === 'gb') {
            return { titulo: 'h2', marca: 'Guiné-Bissau', dek: 'Seleção, clubes e federação. Cada notícia indica a fonte e liga ao texto original.' };
        }
        if (seccaoFixa === 'int') {
            return { titulo: 'h2', marca: 'Internacional', dek: 'Futebol do resto do mundo, reunido a partir das fontes do FootGW.' };
        }
        return null;
    }

    function desenharCapa() {
        const capa = document.getElementById('capa-lider');
        if (!capa || !lideres.length) return;
        capa.innerHTML = fichaLider(lideres[indiceLider], opcoesCapa());
    }

    function estrutura() {
        const ultimas = porData.slice(0, 14);
        const fontesAtivas = fontes.filter((f) => f.ok).length;

        main.innerHTML = `
        <section class="capa" aria-label="Notícia de capa">
            <div class="capa-lider" id="capa-lider"></div>
            <aside class="capa-lista" aria-labelledby="titulo-destaque">
                <h2 class="titulo-seccao" id="titulo-destaque">Também em destaque</h2>
                <ol class="lista-numerada">
                    ${listaDestaque.map((i) => `
                    <li>
                        <a href="noticia.html?id=${encodeURIComponent(i.id)}">${FG.esc(i.titulo)}</a>
                        <p class="linha-meta"><strong>${FG.esc(i.fonte_nome)}</strong><span>${FG.esc(FG.tempoRelativo(i.data))}</span></p>
                    </li>`).join('')}
                </ol>
            </aside>
        </section>

        ${ultimas.length ? `
        <div class="ticker" role="region" aria-label="Última hora">
            <span class="ticker-rotulo">Última hora</span>
            <div class="ticker-janela">
                <div class="ticker-trilho" style="animation-duration:${Math.max(60, ultimas.length * 6)}s">
                    <div class="ticker-grupo">${ultimas.map((i) => `<a href="noticia.html?id=${encodeURIComponent(i.id)}">${FG.esc(i.titulo)}</a>`).join('')}</div>
                    <div class="ticker-grupo" aria-hidden="true">${ultimas.map((i) => `<a href="noticia.html?id=${encodeURIComponent(i.id)}" tabindex="-1">${FG.esc(i.titulo)}</a>`).join('')}</div>
                </div>
            </div>
        </div>` : ''}

        <section class="secao contentor" id="noticias" aria-labelledby="titulo-noticias">
            <div class="cabecalho-secao">
                <h2 id="titulo-noticias">Notícias</h2>
                <p>${D.itens.length} notícias · ${fontesAtivas} de ${fontes.length} fontes ativas</p>
            </div>

            <nav class="segmentado" aria-label="Secção">
                <button type="button" data-seccao="todas">Todas</button>
                <button type="button" data-seccao="gb">Guiné-Bissau <span class="num-contagem" data-contagem="gb"></span></button>
                <button type="button" data-seccao="int">Internacional <span class="num-contagem" data-contagem="int"></span></button>
                <button type="button" data-seccao="guardadas">Guardadas <span class="num-contagem" data-contagem="guardadas"></span></button>
            </nav>

            <div class="ferramentas">
                <div class="pesquisa-linha">
                    <div class="campo">
                        ${FG.icone('lupa', 'ico-lupa')}
                        <label class="sr-only" for="pesquisa">Pesquisar notícias</label>
                        <input id="pesquisa" type="search" placeholder="Pesquisar (ex.: Djurtus, Benfica, CAN)" autocomplete="off" value="${FG.esc(estado.q)}">
                    </div>
                    <label class="sr-only" for="ordem">Ordenar notícias</label>
                    <select id="ordem" class="select">
                        <option value="recentes">Mais recentes</option>
                        <option value="fonte">Por fonte</option>
                    </select>
                    <div class="vista" role="group" aria-label="Modo de visualização">
                        <button type="button" class="botao-vista" data-vista="grelha" aria-label="Ver em grelha" title="Grelha">${FG.icone('grelha')}</button>
                        <button type="button" class="botao-vista" data-vista="lista" aria-label="Ver em lista" title="Lista">${FG.icone('lista')}</button>
                    </div>
                </div>

                <div class="chips" role="group" aria-label="Fonte">
                    <button type="button" data-fonte="">Todas as fontes</button>
                    ${fontes.map((f) => `<button type="button" data-fonte="${FG.esc(f.id)}">${FG.esc(f.nome)}</button>`).join('')}
                </div>

                <div class="ferramentas-rodape">
                    <span id="resultado" aria-live="polite"></span>
                    <button type="button" class="botao-texto" id="limpar" hidden>Limpar filtros</button>
                </div>
            </div>

            <div class="grelha" id="grelha"></div>

            <div class="vazio-caixa" id="vazio" hidden>
                ${FG.bandeira()}
                <h2>Nenhuma notícia encontrada</h2>
                <p>Tente outra palavra, outra fonte, ou volte a todas as notícias.</p>
                <button type="button" class="botao primario" id="limpar-vazio">Limpar filtros</button>
            </div>

            <div class="mais" id="mais" hidden>
                <button type="button" class="botao" id="botao-mais">Ver mais notícias</button>
            </div>
        </section>`;

        grelha = document.getElementById('grelha');
        vazio = document.getElementById('vazio');
        mais = document.getElementById('mais');
        resultado = document.getElementById('resultado');
        limpar = document.getElementById('limpar');
        document.getElementById('ordem').value = estado.ordem;
    }

    function estruturaSeccao() {
        const nome = seccaoFixa === 'gb' ? 'Guiné-Bissau' : 'Internacional';
        const ultimas = universo.slice(0, 14);
        main.innerHTML = `
        ${lideres.length ? `
        <section class="capa capa-curta" aria-label="${FG.esc(nome)}">
            <div class="capa-lider" id="capa-lider"></div>
            ${listaDestaque.length ? `
            <aside class="capa-lista" aria-labelledby="titulo-destaque">
                <h2 class="titulo-seccao" id="titulo-destaque">Também nesta secção</h2>
                <ol class="lista-numerada">
                    ${listaDestaque.map((i) => `
                    <li>
                        <a href="noticia.html?id=${encodeURIComponent(i.id)}">${FG.esc(i.titulo)}</a>
                        <p class="linha-meta"><strong>${FG.esc(i.fonte_nome)}</strong><span>${FG.esc(FG.tempoRelativo(i.data))}</span></p>
                    </li>`).join('')}
                </ol>
            </aside>` : ''}
        </section>` : `
        <header class="cabecalho-pagina contentor">
            <h1>${FG.esc(nome)}</h1>
            <p class="dek">Ainda não há notícias nesta secção.</p>
        </header>`}

        ${ultimas.length ? `
        <div class="ticker" role="region" aria-label="Última hora">
            <span class="ticker-rotulo">${FG.esc(nome)}</span>
            <div class="ticker-janela">
                <div class="ticker-trilho" style="animation-duration:${Math.max(60, ultimas.length * 6)}s">
                    <div class="ticker-grupo">${ultimas.map((i) => `<a href="noticia.html?id=${encodeURIComponent(i.id)}">${FG.esc(i.titulo)}</a>`).join('')}</div>
                    <div class="ticker-grupo" aria-hidden="true">${ultimas.map((i) => `<a href="noticia.html?id=${encodeURIComponent(i.id)}" tabindex="-1">${FG.esc(i.titulo)}</a>`).join('')}</div>
                </div>
            </div>
        </div>` : ''}

        <section class="secao contentor" id="noticias" aria-labelledby="titulo-noticias">
            <div class="cabecalho-secao">
                <h2 id="titulo-noticias">Notícias</h2>
                <p>${universo.length} ${universo.length === 1 ? 'notícia' : 'notícias'} nesta secção</p>
            </div>

            <div class="ferramentas">
                <div class="pesquisa-linha">
                    <div class="campo">
                        ${FG.icone('lupa', 'ico-lupa')}
                        <label class="sr-only" for="pesquisa">Pesquisar notícias</label>
                        <input id="pesquisa" type="search" placeholder="Pesquisar nesta secção" autocomplete="off" value="${FG.esc(estado.q)}">
                    </div>
                    <label class="sr-only" for="ordem">Ordenar notícias</label>
                    <select id="ordem" class="select">
                        <option value="recentes">Mais recentes</option>
                        <option value="fonte">Por fonte</option>
                    </select>
                    <div class="vista" role="group" aria-label="Modo de visualização">
                        <button type="button" class="botao-vista" data-vista="grelha" aria-label="Ver em grelha" title="Grelha">${FG.icone('grelha')}</button>
                        <button type="button" class="botao-vista" data-vista="lista" aria-label="Ver em lista" title="Lista">${FG.icone('lista')}</button>
                    </div>
                </div>

                <div class="chips" role="group" aria-label="Fonte">
                    <button type="button" data-fonte="">Todas as fontes</button>
                    ${fontes.map((f) => `<button type="button" data-fonte="${FG.esc(f.id)}">${FG.esc(f.nome)}</button>`).join('')}
                </div>

                <div class="ferramentas-rodape">
                    <span id="resultado" aria-live="polite"></span>
                    <button type="button" class="botao-texto" id="limpar" hidden>Limpar filtros</button>
                </div>
            </div>

            <div class="grelha" id="grelha"></div>

            <div class="vazio-caixa" id="vazio" hidden>
                ${FG.bandeira()}
                <h2>Nenhuma notícia encontrada</h2>
                <p>Tente outra palavra ou outra fonte.</p>
                <button type="button" class="botao primario" id="limpar-vazio">Limpar filtros</button>
            </div>

            <div class="mais" id="mais" hidden>
                <button type="button" class="botao" id="botao-mais">Ver mais notícias</button>
            </div>
        </section>`;

        grelha = document.getElementById('grelha');
        vazio = document.getElementById('vazio');
        mais = document.getElementById('mais');
        resultado = document.getElementById('resultado');
        limpar = document.getElementById('limpar');
        document.getElementById('ordem').value = estado.ordem;
    }

    // ---------- filtros e lista ----------

    function filtrar() {
        let lista = porData;
        if (estado.seccao === 'gb') lista = lista.filter((i) => i.gb);
        else if (estado.seccao === 'int') lista = lista.filter((i) => !i.gb);
        else if (estado.seccao === 'guardadas') {
            const ids = new Set(FG.guardadas.lista());
            lista = lista.filter((i) => ids.has(i.id));
        }
        if (estado.fonte) lista = lista.filter((i) => i.fonte_id === estado.fonte);

        const termo = FG.normalizar(estado.q.trim());
        if (termo) {
            lista = lista.filter((i) => FG.normalizar(`${i.titulo} ${i.resumo} ${i.fonte_nome}`).includes(termo));
        }
        if (estado.ordem === 'fonte') {
            lista = [...lista].sort((a, b) => a.fonte_nome.localeCompare(b.fonte_nome, 'pt') || b.data - a.data);
        } else if (!estado.fonte) {
            lista = misturarFontes(lista);
        }
        return lista;
    }

    // Uma notícia de cada fonte, à vez, para a grelha não abrir com uma fonte só.
    function misturarFontes(lista) {
        const filas = new Map();
        for (const item of lista) {
            const id = item.fonte_id || item.fonte_nome;
            if (!filas.has(id)) filas.set(id, []);
            filas.get(id).push(item);
        }
        const grupos = [...filas.values()];
        const misturada = [];
        let haMais = true;
        while (haMais) {
            haMais = false;
            for (const grupo of grupos) {
                if (grupo.length) {
                    misturada.push(grupo.shift());
                    haMais = true;
                }
            }
        }
        return misturada;
    }

    const filtrosAtivos = () => Boolean(estado.q || estado.fonte || (!seccaoFixa && estado.seccao !== 'todas') || estado.ordem !== 'recentes');

    // Acrescenta cartões desde "renderizado" até ao limite atual.
    function acrescentar() {
        const fim = Math.min(estado.limite, atual.length);
        let html = '';
        for (let i = renderizado; i < fim; i++) {
            html += FG.cartao(atual[i], { lista: estado.vista === 'lista' });
        }
        grelha.insertAdjacentHTML('beforeend', html);
        renderizado = fim;
    }

    function renderizar() {
        atual = filtrar();
        grelha.className = 'grelha' + (estado.vista === 'lista' ? ' vista-lista' : '');
        grelha.innerHTML = '';
        renderizado = 0;
        acrescentar();
        atualizarInterface();
    }

    // Só carrega mais quando o visitante clica em "Ver mais notícias".
    function verMais() {
        if (estado.limite >= atual.length) return;
        estado.limite += LOTE;
        acrescentar();
        atualizarInterface();
    }

    function atualizarContagens() {
        const gb = D.itens.filter((i) => i.gb).length;
        const guardadas = FG.guardadas.lista().filter((id) => FG.itemPorId(id)).length;
        const valores = { gb, int: D.itens.length - gb, guardadas };
        document.querySelectorAll('[data-contagem]').forEach((el) => {
            el.textContent = valores[el.dataset.contagem];
        });
    }

    function atualizarUrl() {
        const p = new URLSearchParams();
        if (estado.q) p.set('q', estado.q);
        if (!seccaoFixa && estado.seccao !== 'todas') p.set('seccao', estado.seccao);
        if (estado.fonte) p.set('fonte', estado.fonte);
        if (estado.ordem !== 'recentes') p.set('ordem', estado.ordem);
        if (estado.vista !== 'grelha') p.set('vista', estado.vista);
        const qs = p.toString();
        try {
            window.history.replaceState(null, '', qs ? '?' + qs : window.location.pathname);
        } catch (e) {
            // Sem histórico disponível: a página continua a funcionar.
        }
    }

    function atualizarInterface() {
        const total = atual.length;
        const temMais = estado.limite < total;
        const ativos = filtrosAtivos();

        vazio.hidden = total > 0;
        grelha.hidden = total === 0;
        mais.hidden = !temMais;
        limpar.hidden = !ativos;

        const mostrando = Math.min(estado.limite, total);
        resultado.textContent = total === 0
            ? 'Sem resultados'
            : (temMais ? `A mostrar ${mostrando} de ${total} notícias` : `${total} ${total === 1 ? 'notícia' : 'notícias'}`);

        document.querySelectorAll('[data-seccao]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.seccao === estado.seccao)));
        document.querySelectorAll('[data-fonte]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fonte === estado.fonte)));
        document.querySelectorAll('[data-vista]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vista === estado.vista)));

        atualizarContagens();
        atualizarUrl();
    }

    function limparFiltros() {
        estado.q = '';
        estado.seccao = seccaoFixa || 'todas';
        estado.fonte = '';
        estado.ordem = 'recentes';
        estado.limite = LOTE;
        document.getElementById('pesquisa').value = '';
        document.getElementById('ordem').value = 'recentes';
        renderizar();
    }

    // ---------- eventos ----------

    function ligarEventos() {
        const pesquisa = document.getElementById('pesquisa');
        let temporizador = null;

        pesquisa.addEventListener('input', () => {
            clearTimeout(temporizador);
            temporizador = setTimeout(() => {
                estado.q = pesquisa.value;
                estado.limite = LOTE;
                renderizar();
            }, 160);
        });

        document.getElementById('ordem').addEventListener('change', (e) => {
            estado.ordem = e.target.value === 'fonte' ? 'fonte' : 'recentes';
            estado.limite = LOTE;
            renderizar();
        });

        document.querySelectorAll('[data-seccao]').forEach((botao) => {
            botao.addEventListener('click', () => {
                estado.seccao = botao.dataset.seccao;
                estado.limite = LOTE;
                renderizar();
            });
        });

        document.querySelectorAll('[data-fonte]').forEach((botao) => {
            botao.addEventListener('click', () => {
                estado.fonte = botao.dataset.fonte;
                estado.limite = LOTE;
                renderizar();
            });
        });

        document.querySelectorAll('[data-vista]').forEach((botao) => {
            botao.addEventListener('click', () => {
                estado.vista = botao.dataset.vista === 'lista' ? 'lista' : 'grelha';
                renderizar();
            });
        });

        document.getElementById('botao-mais').addEventListener('click', verMais);
        limpar.addEventListener('click', limparFiltros);
        document.getElementById('limpar-vazio').addEventListener('click', limparFiltros);

        // Capa: setas e pontos mudam a notícia de capa.
        const capa = document.getElementById('capa-lider');
        if (capa) capa.addEventListener('click', (e) => {
            const seta = e.target.closest('[data-lider]');
            const ponto = e.target.closest('[data-indice]');
            if (seta) indiceLider = (indiceLider + Number(seta.dataset.lider) + lideres.length) % lideres.length;
            else if (ponto) indiceLider = Number(ponto.dataset.indice);
            else return;
            desenharCapa();
        });

        // Tecla "/" põe o cursor na pesquisa.
        document.addEventListener('keydown', (e) => {
            if (e.key === '/' && !/^(input|textarea|select)$/i.test(e.target.tagName)) {
                e.preventDefault();
                pesquisa.focus();
            }
        });

        // Guardar ou remover pode alterar a secção "Guardadas".
        document.addEventListener('footgw:guardadas', () => {
            if (estado.seccao === 'guardadas') renderizar();
            else atualizarContagens();
        });

        // Vindo do ícone de pesquisa do cabeçalho (index.html#pesquisa).
        if (window.location.hash === '#pesquisa') {
            pesquisa.focus();
            document.getElementById('noticias').scrollIntoView();
        }
    }

    // ---------- arranque ----------

    if (seccaoFixa) estruturaSeccao();
    else estrutura();
    desenharCapa();
    ligarEventos();
    renderizar();
})();
