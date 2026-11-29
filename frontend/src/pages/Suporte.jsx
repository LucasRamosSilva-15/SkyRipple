import React, { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
    FiAlertTriangle,
    FiChevronDown,
    FiCompass,
    FiHeadphones,
    FiHelpCircle,
    FiSearch,
    FiSend,
    FiServer,
    FiSettings,
    FiShield,
    FiSlash,
    FiTag,
    FiTool,
    FiUser,
    FiX
} from 'react-icons/fi';

const CATEGORIES = [
    {
        id: 'Primeiros Passos',
        title: 'Primeiros Passos',
        description: 'Guia básico para novos usuários.',
        icon: FiCompass,
        badgeClass: 'admin-badge-blue'
    },
    {
        id: 'Minha Conta',
        title: 'Minha Conta',
        description: 'Problemas de login e senha.',
        icon: FiUser,
        badgeClass: 'admin-badge-cyan'
    },
    {
        id: 'Segurança & Privacidade',
        title: 'Segurança & Privacidade',
        description: 'Denúncias e bloqueios.',
        icon: FiShield,
        badgeClass: 'admin-badge-red'
    },
    {
        id: 'Problemas Técnicos',
        title: 'Problemas Técnicos',
        description: 'Bugs e erros de conexão.',
        icon: FiSettings,
        badgeClass: 'admin-badge-blue'
    }
];

const ALL_FAQS = [
    {
        category: 'Primeiros Passos',
        question: 'Como mudar meu tema?',
        answer: 'Para alterar seu tema, vá até Configurações > Aparência. Lá você encontrará opções para Modo Claro, Modo Escuro e nossa seleção exclusiva de temas Frutiger Aero.'
    },
    {
        category: 'Minha Conta',
        question: 'Como recuperar minha senha de acesso?',
        answer: 'Na tela de login, clique em "Esqueci minha senha" e informe seu e-mail cadastrado. Um link de redefinição válido será enviado para a sua caixa de entrada.'
    },
    {
        category: 'Primeiros Passos',
        question: 'Como criar uma sala privada?',
        answer: 'No momento as salas privadas estão em desenvolvimento. Você pode criar salas temáticas em Salas ou iniciar conversas com criptografia ponta a ponta em Directs.'
    },
    {
        category: 'Segurança & Privacidade',
        question: 'Minha conta foi banida, o que fazer?',
        answer: 'Se você acredita que seu banimento foi injusto, abra um ticket de suporte detalhando o ocorrido para análise da nossa equipe.'
    },
    {
        category: 'Segurança & Privacidade',
        question: 'Como reportar comportamento abusivo em uma sala?',
        answer: 'Use o menu de ações da mensagem suspeita dentro da sala ou preencha o formulário anônimo "Relatar Usuário ou Sala" abaixo com o ID da ocorrência.'
    },
    {
        category: 'Problemas Técnicos',
        question: 'O SkyRipple é gratuito?',
        answer: 'Sim! O SkyRipple é um projeto acadêmico e de código aberto 100% gratuito.'
    }
];

const QUICK_TAGS = ['Mudar tema', 'Recuperar senha', 'Criar sala privada'];

const BANNED_ROOMS = [
    { name: 'Sala_VIP_Vazame...', reason: 'Spam/Phishing' },
    { name: 'Hacks_Free_2024', reason: 'Malware' },
    { name: 'Bot_Net_Test', reason: 'Abuso de API' }
];

const Suporte = () => {
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState(null);
    const [faqOpen, setFaqOpen] = useState(0);
    const [showAllFaqs, setShowAllFaqs] = useState(false);

    // Formulário de denúncia anônima
    const [reportTarget, setReportTarget] = useState('');
    const [reportReason, setReportReason] = useState('');
    const [reportSubmitting, setReportSubmitting] = useState(false);
    const [reportFeedback, setReportFeedback] = useState({ type: '', text: '' });

    // Modal de Ticket de Suporte
    const [showTicketModal, setShowTicketModal] = useState(false);
    const [ticketSubject, setTicketSubject] = useState('');
    const [ticketCategory, setTicketCategory] = useState('Primeiros Passos');
    const [ticketDescription, setTicketDescription] = useState('');
    const [ticketSubmitting, setTicketSubmitting] = useState(false);
    const [ticketFeedback, setTicketFeedback] = useState({ type: '', text: '' });

    const filteredFaqs = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return ALL_FAQS.filter((item) => {
            const matchesCategory = !selectedCategory || item.category === selectedCategory;
            const matchesSearch =
                !q ||
                item.question.toLowerCase().includes(q) ||
                item.answer.toLowerCase().includes(q) ||
                item.category.toLowerCase().includes(q);
            return matchesCategory && matchesSearch;
        });
    }, [searchQuery, selectedCategory]);

    const visibleFaqs = showAllFaqs ? filteredFaqs : filteredFaqs.slice(0, 4);

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        if (filteredFaqs.length > 0) {
            setFaqOpen(0);
        }
    };

    const handleReportSubmit = async (e) => {
        e.preventDefault();
        if (!reportTarget.trim() || !reportReason.trim()) {
            setReportFeedback({ type: 'error', text: 'Informe o ID do usuário ou sala e o motivo do relato.' });
            return;
        }

        setReportSubmitting(true);
        setReportFeedback({ type: '', text: '' });

        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
        const token = localStorage.getItem('chat_token') || localStorage.getItem('token');

        try {
            if (token) {
                const res = await fetch(`${apiBaseUrl}/reports`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        message_id: reportTarget.trim(),
                        reason: `[Suporte Anônimo - ${reportTarget.trim()}] ${reportReason.trim()}`
                    })
                });
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.error || 'Não foi possível registrar a denúncia.');
                }
            }

            setReportTarget('');
            setReportReason('');
            setReportFeedback({
                type: 'success',
                text: 'Denúncia registrada anonimamente. Nossa equipe de moderação irá analisar o caso.'
            });
        } catch (err) {
            setReportFeedback({
                type: 'error',
                text: err.message || 'Erro ao enviar denúncia. Tente novamente.'
            });
        } finally {
            setReportSubmitting(false);
        }
    };

    const handleTicketSubmit = async (e) => {
        e.preventDefault();
        if (!ticketSubject.trim() || !ticketDescription.trim()) {
            setTicketFeedback({ type: 'error', text: 'Preencha o assunto e a descrição do ticket.' });
            return;
        }

        setTicketSubmitting(true);
        setTicketFeedback({ type: '', text: '' });

        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
        const token = localStorage.getItem('chat_token') || localStorage.getItem('token');

        try {
            if (token) {
                const res = await fetch(`${apiBaseUrl}/feedbacks`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        comment: `[Ticket: ${ticketCategory}] ${ticketSubject.trim()} — ${ticketDescription.trim()}`
                    })
                });
                if (!res.ok) {
                    const errData = await res.json().catch(() => ({}));
                    throw new Error(errData.error || 'Não foi possível abrir o ticket.');
                }
            }

            setTicketSubject('');
            setTicketDescription('');
            setTicketFeedback({
                type: 'success',
                text: 'Ticket enviado com sucesso! Nossa equipe responderá em breve.'
            });
            setTimeout(() => {
                setShowTicketModal(false);
                setTicketFeedback({ type: '', text: '' });
            }, 1400);
        } catch (err) {
            setTicketFeedback({
                type: 'error',
                text: err.message || 'Erro ao enviar ticket de suporte.'
            });
        } finally {
            setTicketSubmitting(false);
        }
    };

    return (
        <div className="flex-1 w-full flex flex-col items-center min-h-[calc(100vh-64px)] relative z-1 bg-transparent">
            <main className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6 flex-1 animate-fade-in-up-1">

                {/* 1. HERO COMPACTO DE BUSCA (Stitch Layout) */}
                <section className="aero-glass-card rounded-[24px] px-6 py-6 flex flex-col items-center text-center gap-3">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60 text-[11px] font-semibold uppercase tracking-wider">
                        <FiTool size={12} />
                        <span>Suporte ao Usuário</span>
                    </span>

                    <div className="flex flex-col items-center gap-1">
                        <h1 className="hero-title text-[28px] sm:text-[32px] font-bold text-sky-600 dark:text-sky-400 tracking-tight leading-tight">
                            Central de Ajuda &amp; Suporte
                        </h1>
                        <p className="text-[14px] text-slate-600 dark:text-slate-400 max-w-2xl">
                            Encontre respostas rápidas, acompanhe o status da rede ou envie um relato.
                        </p>
                    </div>

                    <form onSubmit={handleSearchSubmit} className="w-full max-w-[640px] relative flex items-center mt-1">
                        <input
                            type="search"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Como podemos ajudar hoje?"
                            aria-label="Como podemos ajudar hoje?"
                            className="skeuo-admin-input w-full rounded-full pl-5 pr-14 py-3 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                        />
                        <button
                            type="submit"
                            title="Pesquisar na Central de Ajuda"
                            aria-label="Pesquisar na Central de Ajuda"
                            className="skeuo-btn absolute right-1.5 w-10 h-10 !p-0 rounded-full inline-flex items-center justify-center cursor-pointer"
                        >
                            <FiSearch size={17} />
                        </button>
                    </form>

                    <div className="flex flex-wrap items-center justify-center gap-2">
                        {QUICK_TAGS.map((tag) => (
                            <button
                                key={tag}
                                type="button"
                                onClick={() => setSearchQuery(tag)}
                                className="btn-secondary-glossy px-3 py-1 rounded-full text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
                            >
                                {tag}
                            </button>
                        ))}
                    </div>
                </section>

                {/* 2. GRADE DE 4 CATEGORIAS INTERATIVAS (Stitch Layout) */}
                <section aria-label="Categorias de Suporte" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch animate-fade-in-up-2">
                    {CATEGORIES.map((cat) => {
                        const Icon = cat.icon;
                        const isActive = selectedCategory === cat.id;
                        return (
                            <button
                                key={cat.id}
                                type="button"
                                onClick={() => {
                                    setSelectedCategory(isActive ? null : cat.id);
                                    setFaqOpen(0);
                                }}
                                className={`rounded-xl p-5 h-full text-left flex items-center gap-4 transition-transform duration-150 hover:-translate-y-0.5 cursor-pointer ${
                                    isActive ? 'aero-category-active' : 'aero-glass-card'
                                }`}
                            >
                                <div className={`${cat.badgeClass} w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0`}>
                                    <Icon size={20} />
                                </div>
                                <div className="min-w-0">
                                    <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                                        {cat.title}
                                    </h2>
                                    <p className="text-[13px] text-slate-600 dark:text-slate-400">
                                        {cat.description}
                                    </p>
                                </div>
                            </button>
                        );
                    })}
                </section>

                {/* 3. ÁREA PRINCIPAL EM 2 COLUNAS ESTRITAMENTE ALINHADAS (1fr + 380px) */}
                <section className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-4 items-stretch animate-fade-in-up-3">

                    {/* COLUNA ESQUERDA: Perguntas Frequentes + Relatar Usuário ou Sala */}
                    <div className="flex flex-col gap-4">

                        {/* Card A — Perguntas Frequentes */}
                        <article className="aero-glass-card rounded-2xl p-6 flex flex-col gap-4">
                            <header className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex items-center gap-3">
                                    <div className="admin-badge-blue w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0">
                                        <FiHelpCircle size={17} />
                                    </div>
                                    <h2 className="text-[20px] font-bold text-slate-900 dark:text-slate-50">
                                        Perguntas Frequentes
                                    </h2>
                                </div>

                                <span className="inline-flex items-center px-3 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60 text-[11px] font-semibold">
                                    {selectedCategory || 'Todas as categorias'}
                                </span>
                            </header>

                            <div className="flex flex-col divide-y divide-slate-200/80 dark:divide-slate-700/70 border border-slate-200/80 dark:border-slate-700/70 rounded-xl bg-white/75 dark:bg-slate-900/50 overflow-hidden">
                                {visibleFaqs.length > 0 ? visibleFaqs.map((faq, idx) => {
                                    const isOpen = faqOpen === idx;
                                    return (
                                        <div key={faq.question}>
                                            <button
                                                type="button"
                                                aria-expanded={isOpen}
                                                onClick={() => setFaqOpen(isOpen ? null : idx)}
                                                className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-sky-50/60 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                                            >
                                                <span className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                                                    {faq.question}
                                                </span>
                                                <FiChevronDown
                                                    size={16}
                                                    className={`shrink-0 transition-transform duration-150 ${
                                                        isOpen ? 'rotate-180 text-sky-600 dark:text-sky-400' : 'text-slate-500 dark:text-slate-400'
                                                    }`}
                                                />
                                            </button>

                                            {isOpen && (
                                                <div className="px-4 pb-4">
                                                    <div className="skeuo-well rounded-xl p-3.5">
                                                        <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">
                                                            {faq.answer}
                                                        </p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                }) : (
                                    <div className="p-6 text-center text-[13px] text-slate-500 dark:text-slate-400">
                                        Nenhuma pergunta encontrada para "{searchQuery}".
                                    </div>
                                )}
                            </div>

                            {filteredFaqs.length > 4 && (
                                <div className="flex justify-center">
                                    <button
                                        type="button"
                                        onClick={() => setShowAllFaqs((prev) => !prev)}
                                        className="btn-secondary-glossy inline-flex items-center gap-2 px-5 py-2 rounded-xl text-[13px] font-semibold cursor-pointer"
                                    >
                                        <span>{showAllFaqs ? 'Mostrar menos' : 'Ler mais perguntas'}</span>
                                    </button>
                                </div>
                            )}
                        </article>

                        {/* Card B — Relatar Usuário ou Sala */}
                        <article className="aero-glass-card rounded-2xl p-6 flex flex-col gap-4 flex-1">
                            <header className="flex items-start gap-3">
                                <div className="admin-badge-red w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0">
                                    <FiAlertTriangle size={17} />
                                </div>
                                <div>
                                    <h2 className="text-[20px] font-bold text-slate-900 dark:text-slate-50">
                                        Relatar Usuário ou Sala
                                    </h2>
                                    <p className="text-[13px] text-slate-600 dark:text-slate-400">
                                        Ajude a manter o SkyRipple seguro. Suas denúncias são anônimas.
                                    </p>
                                </div>
                            </header>

                            <form onSubmit={handleReportSubmit} className="flex flex-col gap-3 flex-1 justify-between">
                                <div className="flex flex-col gap-3">
                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="report-target-id" className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                                            ID do Usuário ou Sala
                                        </label>
                                        <input
                                            id="report-target-id"
                                            type="text"
                                            value={reportTarget}
                                            onChange={(e) => setReportTarget(e.target.value)}
                                            placeholder="Ex.: @usuario.sky ou #sala-104"
                                            className="skeuo-admin-input rounded-xl px-3.5 py-2.5 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
                                        />
                                    </div>

                                    <div className="flex flex-col gap-1">
                                        <label htmlFor="report-reason" className="text-[13px] font-semibold text-slate-900 dark:text-slate-100">
                                            Motivo do relato
                                        </label>
                                        <textarea
                                            id="report-reason"
                                            rows={3}
                                            value={reportReason}
                                            onChange={(e) => setReportReason(e.target.value)}
                                            placeholder="Descreva o motivo da denúncia..."
                                            className="skeuo-admin-input rounded-xl px-3.5 py-2.5 text-[14px] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 resize-none"
                                        />
                                    </div>

                                    {reportFeedback.text && (
                                        <p className={`text-[12px] font-semibold ${
                                            reportFeedback.type === 'success'
                                                ? 'text-emerald-700 dark:text-emerald-400'
                                                : 'text-red-600 dark:text-red-400'
                                        }`}>
                                            {reportFeedback.text}
                                        </p>
                                    )}
                                </div>

                                <div className="flex justify-end pt-1">
                                    <button
                                        type="submit"
                                        disabled={reportSubmitting}
                                        className="skeuo-btn-danger inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer disabled:opacity-60"
                                    >
                                        <FiSend size={14} />
                                        <span>{reportSubmitting ? 'Enviando...' : 'Enviar Denúncia Anonimamente'}</span>
                                    </button>
                                </div>
                            </form>
                        </article>
                    </div>

                    {/* COLUNA DIREITA (Sidebar Fixa 380px) */}
                    <aside className="flex flex-col gap-4 justify-between">

                        {/* Card 1 — Status dos Servidores */}
                        <article className="aero-glass-card rounded-2xl p-5 flex flex-col gap-3">
                            <header className="flex items-center gap-3">
                                <div className="admin-badge-blue w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0">
                                    <FiServer size={16} />
                                </div>
                                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-50">
                                    Status dos Servidores
                                </h2>
                            </header>

                            <div className="skeuo-well rounded-xl p-3 flex items-center justify-between gap-3">
                                <span className="text-[15px] font-semibold text-slate-900 dark:text-slate-100">
                                    Sistema Geral
                                </span>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-semibold">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    <span>Operacional</span>
                                </span>
                            </div>

                            <div className="flex items-center justify-between gap-4 px-1">
                                <span className="text-[13px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    Ping Média: <strong className="font-semibold text-slate-900 dark:text-slate-100">42ms</strong>
                                </span>
                                <span className="text-[13px] text-slate-600 dark:text-slate-400 tabular-nums">
                                    Uptime: <strong className="font-semibold text-emerald-700 dark:text-emerald-400">99.9%</strong>
                                </span>
                            </div>

                            <div className="pt-2.5 border-t border-slate-200/80 dark:border-slate-700/70 flex items-center justify-between">
                                <span className="font-mono text-[12px] text-slate-500 dark:text-slate-400 tabular-nums">
                                    Versão: 6.12.0
                                </span>
                            </div>
                        </article>

                        {/* Card 2 — Transparência */}
                        <article className="aero-glass-card rounded-2xl p-5 flex flex-col gap-3">
                            <header className="flex items-center justify-between gap-2">
                                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-50">
                                    Transparência
                                </h2>
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 text-[11px] font-semibold">
                                    Últimas 24h
                                </span>
                            </header>

                            <p className="text-[13px] text-slate-600 dark:text-slate-400">
                                Salas banidas recentemente por violação dos termos.
                            </p>

                            <ul className="flex flex-col gap-2">
                                {BANNED_ROOMS.map((room, idx) => (
                                    <li
                                        key={idx}
                                        className="px-3 py-2 rounded-full bg-red-100/80 text-red-800 dark:bg-red-950/50 dark:text-red-300 flex items-center justify-between gap-2"
                                    >
                                        <span className="flex items-center gap-1.5 min-w-0 font-mono text-[12px] truncate">
                                            <FiSlash size={12} className="shrink-0" />
                                            <span className="truncate">{room.name}</span>
                                        </span>
                                        <span className="text-[11px] font-semibold shrink-0">
                                            [{room.reason}]
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </article>

                        {/* Card 3 — Ainda precisa de ajuda? */}
                        <article className="aero-glass-card rounded-2xl p-5 flex flex-col items-center text-center gap-4 flex-1 justify-between">
                            <div className="flex flex-col items-center gap-2">
                                <div className="admin-badge-blue w-12 h-12 rounded-full flex items-center justify-center text-white">
                                    <FiHeadphones size={20} />
                                </div>
                                <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-50">
                                    Ainda precisa de ajuda?
                                </h2>
                                <p className="text-[13px] text-slate-600 dark:text-slate-400">
                                    Nossa equipe está disponível para resolver problemas complexos.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowTicketModal(true)}
                                className="skeuo-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-semibold cursor-pointer"
                            >
                                <FiTag size={15} />
                                <span>Abrir Ticket de Suporte</span>
                            </button>
                        </article>
                    </aside>
                </section>

                {/* 4. RODAPÉ DISCRETO */}
                <footer className="pt-2 pb-1 flex flex-col items-center gap-1 text-slate-600 dark:text-slate-400">
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-semibold">
                        <Link to="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Documentação API</Link>
                        <span aria-hidden="true">•</span>
                        <Link to="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Termos de Uso</Link>
                        <span aria-hidden="true">•</span>
                        <Link to="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Política de Privacidade</Link>
                    </div>
                    <p className="text-[12px] text-slate-500 dark:text-slate-400">
                        © 2026 SkyRipple Inc. Todos os direitos reservados.
                    </p>
                </footer>

            </main>

            {/* MODAL: ABRIR TICKET DE SUPORTE */}
            {showTicketModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <form onSubmit={handleTicketSubmit} className="aero-glass-card rounded-2xl w-full max-w-lg p-6 flex flex-col gap-4 relative">
                        <button
                            type="button"
                            onClick={() => setShowTicketModal(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                            aria-label="Fechar modal de ticket"
                        >
                            <FiX size={18} />
                        </button>

                        <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-4">
                            <div className="admin-badge-blue w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiHeadphones size={18} />
                            </div>
                            <div>
                                <h3 className="text-[18px] font-bold text-slate-900 dark:text-slate-50">
                                    Abrir Ticket de Suporte
                                </h3>
                                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                    Descreva seu problema para atendimento pela nossa equipe.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    Categoria
                                </label>
                                <select
                                    value={ticketCategory}
                                    onChange={(e) => setTicketCategory(e.target.value)}
                                    className="skeuo-admin-input w-full rounded-xl px-3.5 py-2 text-[13px] cursor-pointer"
                                >
                                    {CATEGORIES.map((c) => (
                                        <option key={c.id} value={c.id}>{c.title}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    Assunto
                                </label>
                                <input
                                    type="text"
                                    value={ticketSubject}
                                    onChange={(e) => setTicketSubject(e.target.value)}
                                    placeholder="Ex.: Erro ao sincronizar conta Google"
                                    required
                                    className="skeuo-admin-input w-full rounded-xl px-3.5 py-2 text-[13px]"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    Descrição detalhada
                                </label>
                                <textarea
                                    rows={4}
                                    value={ticketDescription}
                                    onChange={(e) => setTicketDescription(e.target.value)}
                                    placeholder="Explique o que aconteceu e os passos para reproduzir..."
                                    required
                                    className="skeuo-admin-input w-full rounded-xl px-3.5 py-2 text-[13px] resize-none"
                                />
                            </div>
                            {ticketFeedback.text && (
                                <p className={`text-[12px] font-semibold ${
                                    ticketFeedback.type === 'success'
                                        ? 'text-emerald-700 dark:text-emerald-400'
                                        : 'text-red-600 dark:text-red-400'
                                }`}>
                                    {ticketFeedback.text}
                                </p>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 mt-2">
                            <button
                                type="button"
                                onClick={() => setShowTicketModal(false)}
                                className="btn-secondary-glossy text-sm px-4 py-2 cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                disabled={ticketSubmitting}
                                className="skeuo-btn text-sm px-5 py-2 inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                            >
                                <FiSend size={14} />
                                <span>{ticketSubmitting ? 'Enviando...' : 'Enviar Ticket'}</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default Suporte;
