/* FootGW — base partilhada: utilitários, preferências, cartões, visualização rápida,
   cabeçalho de edição e aviso de notícias novas. */
(function () {
    'use strict';

    const FG = (window.FootGW = window.FootGW || {});
    const dadosIniciais = window.FOOTGW;
    if (dadosIniciais && Array.isArray(dadosIniciais.itens)) {
        const limite = new Date();
        limite.setMonth(limite.getMonth() - 2);
        const corte = Math.floor(limite.getTime() / 1000);
        dadosIniciais.itens = dadosIniciais.itens.filter((item) => Number(item.data) >= corte);
        if (dadosIniciais.fontes) {
            const contagem = {};
            for (const item of dadosIniciais.itens) {
                contagem[item.fonte_id] = (contagem[item.fonte_id] || 0) + 1;
            }
            for (const id of Object.keys(dadosIniciais.fontes)) {
                dadosIniciais.fontes[id].total = contagem[id] || 0;
            }
        }
    }
    const RAIZ = document.documentElement;
    const movimento = window.matchMedia('(prefers-reduced-motion: reduce)');
    FG.reduzirMovimento = () => movimento.matches;

    // ---------- utilitários ----------

    FG.esc = (valor) => String(valor == null ? '' : valor).replace(/[&<>"']/g, (c) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));

    // Só aceita links http/https vindos dos feeds.
    FG.linkSeguro = (url) => (/^https?:\/\//i.test(url || '') ? FG.esc(url) : '#');

    FG.normalizar = (texto) => String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

    FG.resumoCurto = (texto, maximo) => {
        if (!texto || texto.length <= maximo) return texto || '';
        let corte = texto.slice(0, maximo);
        const espaco = corte.lastIndexOf(' ');
        if (espaco > maximo * 0.6) corte = corte.slice(0, espaco);
        return corte.replace(/[ ,;:\-–]+$/, '') + '…';
    };

    FG.dataCompleta = (ts) => new Date(ts * 1000).toLocaleString('pt-PT', {
        timeZone: 'Africa/Bissau', day: 'numeric', month: 'short', year: 'numeric',
        hour: '2-digit', minute: '2-digit',
    });

    FG.dataExtensa = (ts) => {
        const texto = new Date(ts * 1000).toLocaleDateString('pt-PT', {
            timeZone: 'Africa/Bissau', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
        });
        return texto.charAt(0).toUpperCase() + texto.slice(1);
    };

    FG.tempoRelativo = (ts) => {
        const diferenca = Math.floor(Date.now() / 1000) - ts;
        if (diferenca < 60) return 'agora mesmo';
        if (diferenca < 3600) return `há ${Math.floor(diferenca / 60)} min`;
        if (diferenca < 86400) return `há ${Math.floor(diferenca / 3600)} h`;
        if (diferenca < 172800) return 'ontem';
        if (diferenca < 604800) return `há ${Math.floor(diferenca / 86400)} dias`;
        return FG.dataCompleta(ts);
    };

    FG.isoData = (ts) => new Date(ts * 1000).toISOString();

    FG.urlNoticia = (id) => new URL('noticia.html?id=' + encodeURIComponent(id), window.location.href).href;

    let indice = null;
    FG.itemPorId = (id) => {
        if (!indice) {
            const itens = (window.FOOTGW && window.FOOTGW.itens) || [];
            indice = new Map(itens.map((i) => [i.id, i]));
        }
        return indice.get(id) || null;
    };

    // ---------- preferências do visitante (guardadas no navegador) ----------

    const armazenamento = {
        ler(chave, padrao) {
            try {
                const valor = window.localStorage.getItem(chave);
                return valor === null ? padrao : JSON.parse(valor);
            } catch (e) {
                return padrao;
            }
        },
        gravar(chave, valor) {
            try {
                window.localStorage.setItem(chave, JSON.stringify(valor));
            } catch (e) {
                // Sem armazenamento (modo privado, por exemplo): a preferência dura só a sessão.
            }
        },
    };
    FG.armazenamento = armazenamento;

    FG.guardadas = {
        lista: () => armazenamento.ler('footgw-guardadas', []),
        tem(id) { return this.lista().includes(id); },
        alternar(id) {
            const lista = this.lista();
            const existe = lista.includes(id);
            const nova = existe ? lista.filter((x) => x !== id) : [id, ...lista];
            armazenamento.gravar('footgw-guardadas', nova.slice(0, 500));
            return !existe;
        },
    };

    FG.lidas = {
        lista: () => armazenamento.ler('footgw-lidas', []),
        tem(id) { return this.lista().includes(id); },
        marcar(id) {
            const lista = this.lista();
            if (lista.includes(id)) return;
            armazenamento.gravar('footgw-lidas', [id, ...lista].slice(0, 1000));
        },
    };

    // ---------- ícones (linha fina, herdam a cor do texto) ----------

    const CAMINHOS = {
        coracao: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',
        partilhar: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',
        externo: '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/>',
        fechar: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
        seta_esq: '<polyline points="15 18 9 12 15 6"/>',
        seta_dir: '<polyline points="9 18 15 12 9 6"/>',
        lua: '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>',
        sol: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
        lista: '<line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/>',
        grelha: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/>',
        copiar: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
        lupa: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
        menu: '<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="20" y2="17"/>',
        olho: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>',
        escudo: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
        link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
        bola: '<circle cx="12" cy="12" r="10"/><path d="M12 7l4 3-1.5 4.5h-5L8 10z"/>',
    };

    FG.icone = (nome, classe = '') => `<svg class="ico ${classe}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${CAMINHOS[nome] || ''}</svg>`;

    // ---------- bandeira e imagens ----------

    // Faixa vermelha no mastro com estrela preta; amarelo em cima e verde em baixo.
    const BANDEIRA_CORPO = '<rect width="300" height="100" fill="#FCD116"/><rect y="100" width="300" height="100" fill="#009E49"/><rect width="100" height="200" fill="#CE1126"/><polygon fill="#000" points="50,64 58.46,88.35 84.24,88.88 63.70,104.45 71.16,129.12 50,114.4 28.84,129.12 36.30,104.45 15.76,88.88 41.54,88.35"/>';
    FG.bandeira = (classe = 'bandeira') => `<svg class="${classe}" viewBox="0 0 300 200" aria-hidden="true" focusable="false">${BANDEIRA_CORPO}</svg>`;

    // Fundo de cada notícia (a bandeira na Guiné-Bissau, uma bola nas outras). Fica por trás da foto.
    FG.marcador = (item) => `<span class="marcador">${item.gb ? FG.bandeira() : '<span class="bola" aria-hidden="true">⚽</span>'}</span>`;

    // Marcador + foto. Se a foto não carregar, o marcador continua visível.
    FG.media = (item) => `${FG.marcador(item)}${item.imagem ? `<img src="${FG.linkSeguro(item.imagem)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ''}`;

    FG.etiquetas = (item) => `${item.gb ? '<span class="kicker-gb">Guiné-Bissau</span>' : ''}${item.traduzido ? '<span class="tag-traducao" title="Traduzido do inglês">Traduzido</span>' : ''}`;

    // ---------- cartão de notícia ----------

    FG.cartao = (item, opcoes = {}) => {
        const ligacao = `noticia.html?id=${encodeURIComponent(item.id)}`;
        const lista = Boolean(opcoes.lista);
        const guardada = FG.guardadas.tem(item.id);
        const classes = ['cartao', lista ? 'cartao-lista' : '', FG.lidas.tem(item.id) ? 'lida' : ''].filter(Boolean).join(' ');
        const id = FG.esc(item.id);

        return `
        <article class="${classes}" data-id="${id}">
            <a class="cartao-media midia" href="${ligacao}" tabindex="-1" aria-hidden="true">${FG.media(item)}</a>
            <div class="cartao-corpo">
                <p class="kicker"><span class="kicker-fonte">${FG.esc(item.fonte_nome)}</span>${FG.etiquetas(item)}</p>
                <h3 class="cartao-titulo"><a href="${ligacao}">${FG.esc(item.titulo)}</a></h3>
                ${item.resumo ? `<p class="resumo">${FG.esc(FG.resumoCurto(item.resumo, lista ? 150 : 170))}</p>` : ''}
                <footer class="cartao-rodape">
                    <time datetime="${FG.isoData(item.data)}">${FG.esc(FG.tempoRelativo(item.data))}</time>
                    <div class="cartao-acoes">
                        <button class="botao-texto-pequeno" type="button" data-acao="ver" data-id="${id}">Resumo</button>
                        <button class="botao-icone${guardada ? ' ativo' : ''}" type="button" data-acao="guardar" data-id="${id}" aria-pressed="${guardada}" aria-label="${guardada ? 'Remover das guardadas' : 'Guardar notícia'}">${FG.icone('coracao', 'ico-coracao')}</button>
                        <button class="botao-icone" type="button" data-acao="partilhar" data-id="${id}" aria-label="Partilhar notícia">${FG.icone('partilhar')}</button>
                        <a class="link-externo" href="${FG.linkSeguro(item.link)}" target="_blank" rel="noopener noreferrer nofollow" aria-label="Abrir a notícia na fonte original">${FG.icone('externo')}</a>
                    </div>
                </footer>
            </div>
        </article>`;
    };

    // Atualiza todos os botões "guardar" da mesma notícia (cartões e janela).
    FG.atualizarGuardar = (id) => {
        const ativa = FG.guardadas.tem(id);
        document.querySelectorAll(`[data-acao="guardar"][data-id="${id}"]`).forEach((botao) => {
            botao.classList.toggle('ativo', ativa);
            botao.setAttribute('aria-pressed', String(ativa));
            if (botao.hasAttribute('aria-label')) {
                botao.setAttribute('aria-label', ativa ? 'Remover das guardadas' : 'Guardar notícia');
            }
            const rotulo = botao.querySelector('span');
            if (rotulo) rotulo.textContent = ativa ? 'Guardada' : 'Guardar';
        });
    };

    // ---------- avisos, cópia e partilha ----------

    FG.aviso = (texto) => {
        const zona = document.getElementById('avisos');
        if (!zona) return;
        const el = document.createElement('div');
        el.className = 'aviso-flutuante';
        el.setAttribute('role', 'status');
        el.textContent = texto;
        zona.appendChild(el);
        setTimeout(() => el.classList.add('saindo'), 2200);
        setTimeout(() => el.remove(), 2600);
    };

    FG.copiar = async (texto) => {
        try {
            await navigator.clipboard.writeText(texto);
            FG.aviso('Ligação copiada.');
        } catch (e) {
            FG.aviso('Não foi possível copiar a ligação.');
        }
    };

    FG.partilhar = async (item) => {
        const url = FG.urlNoticia(item.id);
        if (navigator.share) {
            try {
                await navigator.share({ title: item.titulo, text: item.titulo, url });
                return;
            } catch (e) {
                if (e && e.name === 'AbortError') return;
            }
        }
        FG.copiar(url);
    };

    // ---------- janela de leitura rápida ----------

    FG.visualizar = (item) => {
        const dialogo = document.getElementById('visualizacao');
        if (!dialogo) return;
        const guardada = FG.guardadas.tem(item.id);
        const id = FG.esc(item.id);
        const original = item.traduzido
            ? `<p class="original">Título original (inglês): <em>${FG.esc(item.titulo_original)}</em></p>`
            : '';

        dialogo.querySelector('.dialogo-corpo').innerHTML = `
            <div class="dialogo-media midia">${FG.media(item)}</div>
            <div class="dialogo-texto">
                <p class="kicker"><span class="kicker-fonte">${FG.esc(item.fonte_nome)}</span>${FG.etiquetas(item)}</p>
                <h2 id="vis-titulo">${FG.esc(item.titulo)}</h2>
                ${original}
                <p class="lead-vis">${FG.esc(item.resumo || 'Esta fonte não disponibiliza resumo para esta notícia.')}</p>
                <p class="meta-vis"><time datetime="${FG.isoData(item.data)}">${FG.esc(FG.dataCompleta(item.data))}</time></p>
                <div class="acoes-grandes">
                    <a class="botao primario" href="noticia.html?id=${encodeURIComponent(item.id)}">Abrir página completa</a>
                    <a class="botao" href="${FG.linkSeguro(item.link)}" target="_blank" rel="noopener noreferrer nofollow">Notícia em ${FG.esc(item.fonte_nome)} ${FG.icone('externo')}</a>
                </div>
                <div class="acoes-linha">
                    <button class="botao-fantasma${guardada ? ' ativo' : ''}" type="button" data-acao="guardar" data-id="${id}" aria-pressed="${guardada}">${FG.icone('coracao', 'ico-coracao')}<span>${guardada ? 'Guardada' : 'Guardar'}</span></button>
                    <button class="botao-fantasma" type="button" data-acao="partilhar" data-id="${id}">${FG.icone('partilhar')}<span>Partilhar</span></button>
                    <button class="botao-fantasma" type="button" data-acao="copiar" data-id="${id}">${FG.icone('copiar')}<span>Copiar ligação</span></button>
                </div>
            </div>`;

        FG.lidas.marcar(item.id);
        document.querySelectorAll(`.cartao[data-id="${item.id}"]`).forEach((c) => c.classList.add('lida'));

        if (typeof dialogo.showModal === 'function') dialogo.showModal();
        else dialogo.setAttribute('open', '');
    };

    // ---------- eventos globais (delegação) ----------

    document.addEventListener('click', (evento) => {
        const alvo = evento.target.closest('[data-acao], [data-fechar]');
        if (!alvo) return;

        if (alvo.hasAttribute('data-fechar')) {
            const dialogo = alvo.closest('dialog');
            if (dialogo) dialogo.close();
            return;
        }

        const acao = alvo.dataset.acao;
        const id = alvo.dataset.id;
        const item = id ? FG.itemPorId(id) : null;
        if (!item) return;

        if (acao === 'ver') {
            FG.visualizar(item);
        } else if (acao === 'guardar') {
            const ativa = FG.guardadas.alternar(id);
            FG.atualizarGuardar(id);
            FG.aviso(ativa ? 'Notícia guardada.' : 'Notícia removida das guardadas.');
            document.dispatchEvent(new CustomEvent('footgw:guardadas'));
        } else if (acao === 'partilhar') {
            FG.partilhar(item);
        } else if (acao === 'copiar') {
            FG.copiar(FG.urlNoticia(item.id));
        }
    });

    // ---------- tema (claro, como um jornal impresso; ou escuro) ----------

    const CHAVE_TEMA = 'footgw-tema';

    FG.temaAtual = () => RAIZ.dataset.tema || 'claro';

    function atualizarBotaoTema() {
        const botao = document.querySelector('.botao-tema');
        if (!botao) return;
        const escuro = FG.temaAtual() === 'escuro';
        botao.innerHTML = FG.icone(escuro ? 'sol' : 'lua');
        botao.setAttribute('aria-label', escuro ? 'Mudar para tema claro' : 'Mudar para tema escuro');
    }

    function ligarTema() {
        const guardado = armazenamento.ler(CHAVE_TEMA, null);
        if (guardado) RAIZ.dataset.tema = guardado;
        atualizarBotaoTema();

        const botao = document.querySelector('.botao-tema');
        if (!botao) return;
        botao.addEventListener('click', () => {
            const novo = FG.temaAtual() === 'escuro' ? 'claro' : 'escuro';
            RAIZ.dataset.tema = novo;
            armazenamento.gravar(CHAVE_TEMA, novo);
            atualizarBotaoTema();
        });
    }

    // ---------- menu, cabeçalho e navegação ----------

    function ligarMenu() {
        const botao = document.querySelector('.botao-menu');
        const menu = document.getElementById('menu-principal');
        if (!botao || !menu) return;

        botao.innerHTML = FG.icone('menu');
        const fechar = () => {
            menu.classList.remove('aberto');
            botao.setAttribute('aria-expanded', 'false');
        };

        botao.addEventListener('click', () => {
            const aberto = menu.classList.toggle('aberto');
            botao.setAttribute('aria-expanded', String(aberto));
        });
        menu.addEventListener('click', (evento) => {
            if (evento.target.closest('a')) fechar();
        });
        document.addEventListener('keydown', (evento) => {
            if (evento.key === 'Escape') fechar();
        });
        document.addEventListener('click', (evento) => {
            if (!evento.target.closest('.cabecalho')) fechar();
        });
    }

    function ligarCabecalho() {
        const cabecalho = document.querySelector('.cabecalho');
        if (!cabecalho) return;
        const atualizar = () => cabecalho.classList.toggle('rolado', window.scrollY > 8);
        window.addEventListener('scroll', atualizar, { passive: true });
        atualizar();
    }

    function marcarNavegacao() {
        const pagina = document.body.dataset.pagina;
        let ativo = '';
        if (pagina === 'fontes') ativo = 'fontes';
        else if (pagina === 'gb') ativo = 'gb';
        else if (pagina === 'int') ativo = 'int';
        else if (pagina === 'inicio') {
            ativo = 'inicio';
            if (window.location.hash === '#guine-bissau') ativo = 'gb';
            if (window.location.hash === '#internacional') ativo = 'int';
        }
        document.querySelectorAll('[data-nav]').forEach((a) => {
            a.classList.toggle('ativo', a.dataset.nav === ativo);
        });
    }

    function ligarDialogo() {
        const dialogo = document.getElementById('visualizacao');
        if (!dialogo) return;
        // Clicar fora do conteúdo (no fundo escurecido) fecha a janela.
        dialogo.addEventListener('click', (evento) => {
            if (evento.target === dialogo) dialogo.close();
        });
    }

    // ---------- cabeçalho de edição: data, "ao vivo" e notícias novas ----------

    function mostrarAtualizacao() {
        const el = document.getElementById('atualizacao');
        const dados = window.FOOTGW;
        if (!el || !dados || !dados.atualizado_em) return;
        el.textContent = `Atualizado ${FG.tempoRelativo(dados.atualizado_em)}`;
    }

    function preencherData() {
        const el = document.getElementById('data-edicao');
        if (el) el.textContent = FG.dataExtensa(Math.floor(Date.now() / 1000));
    }

    // A procura das fontes corre no servidor. A página só pede que comece e, quando
    // houver dados novos, avisa. Não recarrega sozinha, para não interromper a leitura.
    let ultimoAtualizado = (window.FOOTGW && window.FOOTGW.atualizado_em) || 0;
    let aEsperarDados = false;

    FG.verificarNovidades = () => {
        const script = document.createElement('script');
        script.src = 'dados/noticias.js?v=' + Date.now();
        script.onload = () => {
            const novo = (window.FOOTGW && window.FOOTGW.atualizado_em) || 0;
            if (novo > ultimoAtualizado) {
                ultimoAtualizado = novo;
                aEsperarDados = false;
                const aviso = document.getElementById('novidades');
                if (aviso) aviso.hidden = false;
                mostrarAtualizacao();
            }
            script.remove();
        };
        script.onerror = () => script.remove();
        document.head.appendChild(script);
    };

    function marcarProcura() {
        const el = document.getElementById('atualizacao');
        if (el) el.textContent = 'A procurar notícias…';
    }

    function acompanharProcura() {
        if (aEsperarDados) return;
        aEsperarDados = true;
        marcarProcura();
        let tentativas = 0;
        const id = setInterval(() => {
            tentativas += 1;
            if (!aEsperarDados || tentativas > 15) {
                clearInterval(id);
                if (aEsperarDados) {
                    aEsperarDados = false;
                    mostrarAtualizacao();
                }
                return;
            }
            FG.verificarNovidades();
        }, 20000);
    }

    function pedirAtualizacao() {
        fetch('atualizar.php', { cache: 'no-store', headers: { Accept: 'application/json' } })
            .then((resposta) => (resposta.ok ? resposta.json() : null))
            .then((info) => {
                if (!info) return;
                if (info.estado === 'iniciada' || info.estado === 'a correr') acompanharProcura();
            })
            .catch(() => {});
    }

    function ligarNovidades() {
        const botao = document.getElementById('botao-atualizar');
        if (botao) botao.addEventListener('click', () => window.location.reload());
        pedirAtualizacao();
        setInterval(pedirAtualizacao, 15 * 60 * 1000);
        setInterval(FG.verificarNovidades, 5 * 60 * 1000);
    }

    window.addEventListener('hashchange', marcarNavegacao);

    ligarTema();
    ligarMenu();
    ligarCabecalho();
    ligarDialogo();
    marcarNavegacao();
    preencherData();
    mostrarAtualizacao();
    ligarNovidades();
})();
