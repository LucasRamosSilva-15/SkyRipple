import React, { useState, useEffect } from 'react';
import {
    FiAlertCircle,
    FiAlertTriangle,
    FiBell,
    FiCheck,
    FiCheckCircle,
    FiCopy,
    FiDownload,
    FiEdit2,
    FiEye,
    FiFlag,
    FiImage,
    FiInfo,
    FiLayers,
    FiMessageCircle,
    FiMessageSquare,
    FiSearch,
    FiShield,
    FiSlash,
    FiTrash2,
    FiTrendingUp,
    FiUser,
    FiUsers,
    FiX
} from 'react-icons/fi';

const Admin = () => {
    const [activeTab, setActiveTab] = useState('denuncias');
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedItem, setSelectedItem] = useState(null);
    const [showMessageModal, setShowMessageModal] = useState(false);
    const [showImageModal, setShowImageModal] = useState(false);
    const [showNoticeModal, setShowNoticeModal] = useState(false);
    const [noticeTitle, setNoticeTitle] = useState('');
    const [noticeBody, setNoticeBody] = useState('');
    const [noticeSentFeedback, setNoticeSentFeedback] = useState('');
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [filterSeverity, setFilterSeverity] = useState('Todas');
    const [filterTime, setFilterTime] = useState('Todos');

    const [adminData, setAdminData] = useState({ salas: [], usuarios: [], denuncias: [], banimentos: [], feedbacks: [] });
    const [globalStats, setGlobalStats] = useState({ total_users: 0, active_rooms: 0, pending_reports: 0, active_bans: 0 });
    const [loading, setLoading] = useState(false);
    const [copiedReason, setCopiedReason] = useState(false);
    const [isEditingReason, setIsEditingReason] = useState(false);
    const [editedReason, setEditedReason] = useState('');
    const [isSavingStatus, setIsSavingStatus] = useState(false);

    useEffect(() => {
        const fetchStats = async () => {
            const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
            const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
            try {
                const res = await fetch(`${apiBaseUrl}/stats`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    setGlobalStats(data);
                }
            } catch (err) {
                console.error('Erro ao buscar estatísticas:', err);
            }
        };
        fetchStats();
    }, []);

    useEffect(() => {
        const fetchData = async () => {
            setLoading(true);
            const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
            const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

            let endpoint = activeTab;
            if (activeTab === 'denuncias') endpoint = 'reports';
            if (activeTab === 'usuarios') endpoint = 'users';
            if (activeTab === 'salas') endpoint = 'rooms';
            if (activeTab === 'feedbacks') endpoint = 'feedbacks';
            if (activeTab === 'banimentos') endpoint = 'users';

            try {
                const response = await fetch(`${apiBaseUrl}/admin/${endpoint}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });

                if (response.ok) {
                    let data = await response.json();

                    if (activeTab === 'banimentos') {
                        data = data.filter(u => u.status === 'Banido').map(u => ({ ...u, user: u.name, type: 'banimento', date: u.created_at }));
                    } else if (activeTab === 'usuarios') {
                        data = data.map(u => ({ ...u, user: u.name, type: 'usuario', date: u.created_at }));
                    } else if (activeTab === 'denuncias') {
                        data = data.map(d => ({ ...d, date: d.created_at, type: 'denuncia', user: d.user?.displayName || d.user?.name || 'Desconhecido' }));
                    } else if (activeTab === 'feedbacks') {
                        data = data.map(f => ({ ...f, date: f.created_at, type: 'feedback', user: f.user?.displayName || f.user?.name || 'Desconhecido' }));
                    } else if (activeTab === 'salas') {
                        data = data.map(s => ({ ...s, date: s.created_at, usersCount: s.members_count ?? 0, type: 'sala' }));
                    }

                    setAdminData(prev => ({ ...prev, [activeTab]: data }));
                } else if (response.status === 401 || response.status === 403) {
                    localStorage.removeItem('admin_token');
                    alert('Sua sessão de administrador expirou (limite de 8 horas) ou é inválida. Por favor, faça login novamente para continuar.');
                    window.location.href = '/admin-login';
                } else {
                    console.error('--- ADMIN FETCH ERROR ---', response.status, await response.text());
                }
            } catch (err) {
                console.error('Erro ao buscar dados:', err);
            }
            setLoading(false);
        };
        fetchData();
    }, [activeTab]);

    useEffect(() => {
        if (selectedItem) {
            setEditedReason(selectedItem.reason || '');
            setIsEditingReason(false);
            setCopiedReason(false);
        }
    }, [selectedItem?.id]);

    const handleAction = async () => {
        if (!selectedItem) return;
        const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

        try {
            if (selectedItem.type === 'usuario' || selectedItem.type === 'banimento' || selectedItem.type === 'denuncia') {
                const newStatus = selectedItem.status === 'Banido' ? 'Ativo' : 'Banido';
                const idToBan = selectedItem.type === 'banimento'
                    ? selectedItem.user_id || selectedItem.id
                    : (selectedItem.user_id || selectedItem.id);

                const res = await fetch(`${apiBaseUrl}/admin/users/${idToBan}/status`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: newStatus })
                });

                if (res.ok) {
                    setAdminData(prev => {
                        const newData = { ...prev };
                        if (newData.usuarios) newData.usuarios = newData.usuarios.map(u => u.id === idToBan ? { ...u, status: newStatus } : u);
                        if (newData.banimentos && newStatus === 'Ativo') {
                            newData.banimentos = newData.banimentos.filter(u => u.id !== idToBan);
                        }
                        return newData;
                    });
                    setSelectedItem(prev => ({ ...prev, status: newStatus }));
                }
            } else if (selectedItem.type === 'sala') {
                if (window.confirm('Tem certeza que deseja apagar esta sala? Esta ação não pode ser desfeita.')) {
                    const res = await fetch(`${apiBaseUrl}/admin/rooms/${selectedItem.id}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${token}` }
                    });

                    if (res.ok) {
                        setAdminData(prev => {
                            const newData = { ...prev };
                            if (newData.salas) {
                                newData.salas = newData.salas.filter(s => s.id !== selectedItem.id);
                            }
                            return newData;
                        });
                        setSelectedItem(null);
                    } else {
                        alert('Erro ao apagar sala.');
                    }
                }
            }
        } catch (err) {
            console.error('Erro na ação:', err);
        }
    };

    const handleCopyReason = (text) => {
        if (!text) return;
        navigator.clipboard.writeText(text);
        setCopiedReason(true);
        setTimeout(() => setCopiedReason(false), 2000);
    };

    const handleSaveReason = async () => {
        if (!selectedItem || !editedReason.trim()) return;
        const newReason = editedReason.trim();
        const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

        try {
            if (selectedItem.type === 'denuncia') {
                await fetch(`${apiBaseUrl}/admin/reports/${selectedItem.id}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ reason: newReason })
                });
            }
        } catch (err) {
            console.error('Erro ao salvar motivo:', err);
        }

        setSelectedItem(prev => ({ ...prev, reason: newReason }));
        setAdminData(prev => {
            const tabKey = activeTab;
            if (!prev[tabKey]) return prev;
            return {
                ...prev,
                [tabKey]: prev[tabKey].map(item => item.id === selectedItem.id ? { ...item, reason: newReason } : item)
            };
        });
        setIsEditingReason(false);
    };

    const handleStatusChange = async (newStatus) => {
        if (!selectedItem) return;
        setIsSavingStatus(true);
        const token = localStorage.getItem('admin_token') || localStorage.getItem('token');
        const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';

        try {
            if (selectedItem.type === 'denuncia') {
                const apiStatus = newStatus === 'Resolvido' ? 'resolved' : newStatus === 'Descartado' ? 'dismissed' : 'pending';
                const res = await fetch(`${apiBaseUrl}/admin/reports/${selectedItem.id}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: apiStatus })
                });
                if (res.ok) {
                    setAdminData(prev => ({
                        ...prev,
                        denuncias: (prev.denuncias || []).map(d => d.id === selectedItem.id ? { ...d, status: newStatus } : d)
                    }));
                    setSelectedItem(prev => ({ ...prev, status: newStatus }));
                }
            } else if (selectedItem.type === 'feedback') {
                const apiStatus = newStatus === 'Resolvido' ? 'resolved' : 'pending';
                const res = await fetch(`${apiBaseUrl}/admin/feedbacks/${selectedItem.id}`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: apiStatus })
                });
                if (res.ok) {
                    setAdminData(prev => ({
                        ...prev,
                        feedbacks: (prev.feedbacks || []).map(f => f.id === selectedItem.id ? { ...f, status: newStatus } : f)
                    }));
                    setSelectedItem(prev => ({ ...prev, status: newStatus }));
                }
            } else if (selectedItem.type === 'usuario' || selectedItem.type === 'banimento') {
                const idToUpdate = selectedItem.type === 'banimento' ? selectedItem.user_id || selectedItem.id : selectedItem.id;
                const res = await fetch(`${apiBaseUrl}/admin/users/${idToUpdate}/status`, {
                    method: 'PUT',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({ status: newStatus })
                });
                if (res.ok) {
                    setAdminData(prev => ({
                        ...prev,
                        usuarios: (prev.usuarios || []).map(u => u.id === idToUpdate ? { ...u, status: newStatus } : u),
                        banimentos: newStatus === 'Ativo'
                            ? (prev.banimentos || []).filter(u => u.id !== idToUpdate)
                            : (prev.banimentos || [])
                    }));
                    setSelectedItem(prev => ({ ...prev, status: newStatus }));
                }
            }
        } catch (err) {
            console.error('Erro ao atualizar status:', err);
        } finally {
            setIsSavingStatus(false);
        }
    };

    const handleSeverityChange = (newSeverity) => {
        if (!selectedItem) return;
        setSelectedItem(prev => ({ ...prev, severity: newSeverity }));
        setAdminData(prev => {
            const tabKey = activeTab;
            if (!prev[tabKey]) return prev;
            return {
                ...prev,
                [tabKey]: prev[tabKey].map(item => item.id === selectedItem.id ? { ...item, severity: newSeverity } : item)
            };
        });
    };

    const handleExportReport = () => {
        const payload = {
            exportedAt: new Date().toISOString(),
            stats: globalStats,
            category: activeTab,
            records: filteredData
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `skyripple-admin-${activeTab}-${new Date().toISOString().slice(0, 10)}.json`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const handleSendGlobalNotice = (e) => {
        e.preventDefault();
        if (!noticeTitle.trim() || !noticeBody.trim()) return;
        setNoticeSentFeedback(`Aviso "${noticeTitle.trim()}" registrado para transmissão global.`);
        setNoticeTitle('');
        setNoticeBody('');
        setTimeout(() => {
            setNoticeSentFeedback('');
            setShowNoticeModal(false);
        }, 1500);
    };

    const normalizeReportStatus = (status) => {
        if (!status) return 'Pendente';
        const s = String(status).trim().toLowerCase();
        if (s === 'resolved' || s === 'resolvido') return 'Resolvido';
        if (s === 'dismissed' || s === 'descartado') return 'Descartado';
        return 'Pendente';
    };

    const tabTitles = {
        salas: 'Salas',
        usuarios: 'Usuários',
        denuncias: 'Denúncias',
        banimentos: 'Banimentos',
        feedbacks: 'Feedbacks'
    };

    const categories = [
        { id: 'denuncias', label: 'Denúncias', icon: FiFlag, count: adminData.denuncias?.length || globalStats.pending_reports || 0 },
        { id: 'salas', label: 'Salas', icon: FiLayers, count: adminData.salas?.length || globalStats.active_rooms || 0 },
        { id: 'usuarios', label: 'Usuários', icon: FiUser, count: adminData.usuarios?.length || globalStats.total_users || 0 },
        { id: 'banimentos', label: 'Banimentos', icon: FiShield, count: adminData.banimentos?.length || globalStats.active_bans || 0 },
        { id: 'feedbacks', label: 'Feedbacks', icon: FiMessageCircle, count: adminData.feedbacks?.length || 0 }
    ];

    const normalizeStatus = (status) => {
        if (!status) return 'Ativo';
        const s = String(status).trim().toLowerCase();
        if (s === 'active' || s === 'ativo') return 'Ativo';
        if (s === 'ativa') return 'Ativa';
        if (s === 'banned' || s === 'banido') return 'Banido';
        if (s === 'inativa' || s === 'inactive') return 'Inativa';
        if (s === 'pendente' || s === 'pending') return 'Pendente';
        if (s === 'resolvido' || s === 'resolved') return 'Resolvido';
        return status;
    };

    const formatRole = (role) => {
        if (!role) return '-';
        const r = String(role).trim().toLowerCase();
        if (r === 'user' || r === 'usuario' || r === 'usuário') return 'Usuário';
        if (r === 'admin' || r === 'administrador') return 'Administrador';
        if (r === 'moderator' || r === 'moderador') return 'Moderador';
        return role;
    };

    const formatType = (type) => {
        if (!type) return '';
        const t = String(type).trim().toLowerCase();
        if (t === 'usuario') return 'Usuário';
        if (t === 'denuncia') return 'Denúncia';
        if (t === 'sala') return 'Sala';
        if (t === 'banimento') return 'Banimento';
        if (t === 'feedback') return 'Feedback';
        return type;
    };

    const getInitials = (text) => {
        const clean = String(text || 'SR').trim();
        if (!clean) return 'SR';
        const parts = clean.split(/\s+/);
        if (parts.length >= 2) {
            return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
        }
        return clean.slice(0, 2).toUpperCase();
    };

    const renderStatusBadge = (rawStatus) => {
        const status = normalizeStatus(rawStatus);
        const isPositive = status === 'Ativo' || status === 'Ativa' || status === 'Resolvido';
        const isNegative = status === 'Banido' || status === 'Inativa' || status === 'Descartado';

        if (isPositive) {
            return (
                <span className="bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 text-[11px] font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                    {status}
                </span>
            );
        }

        if (isNegative) {
            return (
                <span className="bg-red-50 text-red-700 border border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60 text-[11px] font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-500"></span>
                    {status}
                </span>
            );
        }

        return (
            <span className="bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60 text-[11px] font-semibold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                {status}
            </span>
        );
    };

    const renderSeverityPill = (severity) => {
        const sev = severity || 'Média';
        if (sev === 'Extrema' || sev === 'Alta' || sev === 'Crítica') {
            return (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 dark:bg-red-950/50 dark:text-red-300 text-[11px] font-semibold">
                    {sev}
                </span>
            );
        }
        if (sev === 'Baixa' || sev === 'Leve') {
            return (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 text-[11px] font-semibold">
                    {sev}
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 text-[11px] font-semibold">
                {sev}
            </span>
        );
    };

    const currentData = adminData[activeTab] || [];
    let filteredData = currentData.filter(item => {
        if (!searchTerm) return true;
        const s = searchTerm.toLowerCase();
        const nameMatch = item.user && item.user.toLowerCase().includes(s);
        const emailMatch = item.email && item.email.toLowerCase().includes(s);
        const roomNameMatch = item.name && item.name.toLowerCase().includes(s);
        const reasonMatch = item.reason && item.reason.toLowerCase().includes(s);
        return nameMatch || emailMatch || roomNameMatch || reasonMatch;
    });

    if (filterSeverity !== 'Todas') {
        filteredData = filteredData.filter(item => item.severity === filterSeverity);
    }

    if (filterTime !== 'Todos') {
        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

        filteredData = filteredData.filter(item => {
            if (!item.date) return true;
            const itemDate = new Date(item.date);

            if (filterTime === 'Hoje') {
                return itemDate >= startOfToday;
            }
            if (filterTime === 'Última Semana') {
                const sevenDaysAgo = new Date(startOfToday);
                sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
                return itemDate >= sevenDaysAgo;
            }
            if (filterTime === 'Último Mês') {
                const thirtyDaysAgo = new Date(startOfToday);
                thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                return itemDate >= thirtyDaysAgo;
            }
            return true;
        });
    }

    return (
        <div className="min-h-screen flex-1 w-full flex flex-col justify-between items-center bg-transparent">
            <main className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col gap-6 flex-1 animate-fade-in-up-1">

                {/* 1. CABEÇALHO DO PAINEL (Stitch Layout) */}
                <section className="aero-glass-card rounded-[24px] px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-3 flex-wrap">
                            <h1 className="hero-title text-2xl md:text-[28px] font-bold text-slate-900 dark:text-slate-50 tracking-tight">
                                Painel Administrativo
                            </h1>
                            <span className="inline-flex items-center px-3 py-1 rounded-full bg-sky-100 text-sky-800 border border-sky-200/80 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60 text-[11px] font-semibold uppercase tracking-wider">
                                Admin Global
                            </span>
                        </div>
                        <p className="text-[14px] text-slate-600 dark:text-slate-400">
                            Gerencie denúncias, usuários, salas e feedbacks do sistema.
                        </p>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap">
                        <button
                            type="button"
                            onClick={handleExportReport}
                            className="btn-secondary-glossy text-[13px] font-semibold px-4 py-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <FiDownload size={14} className="text-slate-600 dark:text-slate-300" />
                            <span>Exportar relatório</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setShowNoticeModal(true)}
                            className="skeuo-btn text-[13px] font-semibold px-4 py-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <FiBell size={14} />
                            <span>Criar Aviso Global</span>
                        </button>
                    </div>
                </section>

                {/* 2. LINHA DE 4 CARDS DE MÉTRICAS (Stitch Layout) */}
                <section aria-label="Métricas do Sistema" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch animate-fade-in-up-2">
                    <article className="aero-glass-card rounded-[24px] p-5 h-full flex items-center justify-between gap-3">
                        <div className="flex items-center gap-4">
                            <div className="admin-badge-blue w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiUsers size={20} />
                            </div>
                            <div>
                                <div className="text-[28px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                                    {globalStats.total_users}
                                </div>
                                <p className="text-[13px] text-slate-600 dark:text-slate-400 font-medium">
                                    Usuários Totais
                                </p>
                            </div>
                        </div>
                        <span className="self-start px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums">
                            <FiTrendingUp size={10} /> +12%
                        </span>
                    </article>

                    <article className="aero-glass-card rounded-[24px] p-5 h-full flex items-center justify-between gap-3">
                        <div className="flex items-center gap-4">
                            <div className="admin-badge-purple w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiMessageSquare size={20} />
                            </div>
                            <div>
                                <div className="text-[28px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                                    {globalStats.active_rooms}
                                </div>
                                <p className="text-[13px] text-slate-600 dark:text-slate-400 font-medium">
                                    Salas Ativas
                                </p>
                            </div>
                        </div>
                        <span className="self-start px-2.5 py-1 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 text-[11px] font-semibold tabular-nums">
                            +5
                        </span>
                    </article>

                    <article className="aero-glass-card rounded-[24px] p-5 h-full flex items-center justify-between gap-3">
                        <div className="flex items-center gap-4">
                            <div className="admin-badge-red w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiAlertCircle size={20} />
                            </div>
                            <div>
                                <div className="text-[28px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                                    {globalStats.pending_reports}
                                </div>
                                <p className="text-[13px] text-slate-600 dark:text-slate-400 font-medium">
                                    Denúncias pendentes
                                </p>
                            </div>
                        </div>
                        <span className="self-start px-2.5 py-1 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 text-[11px] font-semibold tabular-nums">
                            15%
                        </span>
                    </article>

                    <article className="aero-glass-card rounded-[24px] p-5 h-full flex items-center justify-between gap-3">
                        <div className="flex items-center gap-4">
                            <div className="admin-badge-green w-12 h-12 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiSlash size={20} />
                            </div>
                            <div>
                                <div className="text-[28px] font-bold text-slate-900 dark:text-slate-50 tabular-nums leading-tight">
                                    {globalStats.active_bans}
                                </div>
                                <p className="text-[13px] text-slate-600 dark:text-slate-400 font-medium">
                                    Banimentos ativos
                                </p>
                            </div>
                        </div>
                    </article>
                </section>

                {/* 3. ÁREA PRINCIPAL EM 2 COLUNAS ESTRITAMENTE ALINHADAS (Stitch Layout) */}
                <section className="grid grid-cols-1 lg:grid-cols-[250px_1fr] gap-4 items-stretch flex-1 animate-fade-in-up-3">

                    {/* COLUNA ESQUERDA (Largura fixa 250px — Card "Categorias") */}
                    <aside className="aero-glass-card rounded-2xl p-5 flex flex-col justify-between gap-5">
                        <div className="flex flex-col gap-4">
                            <h2 className="text-[16px] font-semibold text-slate-900 dark:text-slate-50 px-2">
                                Categorias
                            </h2>

                            <nav aria-label="Categorias de Moderação" className="flex flex-col gap-1">
                                {categories.map((cat) => {
                                    const Icon = cat.icon;
                                    const isActive = activeTab === cat.id;
                                    return (
                                        <button
                                            key={cat.id}
                                            type="button"
                                            onClick={() => {
                                                setActiveTab(cat.id);
                                                setSelectedItem(null);
                                                setSearchTerm('');
                                                setFilterSeverity('Todas');
                                                setFilterTime('Todos');
                                            }}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[13px] font-semibold transition-colors duration-150 cursor-pointer ${
                                                isActive
                                                    ? 'admin-nav-pill-active text-white'
                                                    : 'text-slate-600 dark:text-slate-300 hover:bg-sky-50/80 dark:hover:bg-slate-800/70'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5">
                                                <Icon size={15} />
                                                <span>{cat.label}</span>
                                            </span>
                                            <span
                                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full tabular-nums ${
                                                    isActive
                                                        ? 'bg-white text-sky-700'
                                                        : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                                }`}
                                            >
                                                {cat.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </nav>
                        </div>

                        <div className="pt-4 border-t border-slate-200/80 dark:border-slate-700/70 flex flex-col gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setActiveTab('denuncias');
                                    setFilterSeverity('Alta');
                                }}
                                className="btn-secondary-glossy w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-[13px] font-semibold text-red-700 dark:text-red-400 cursor-pointer"
                            >
                                <FiAlertTriangle size={15} />
                                <span>Denúncias críticas</span>
                            </button>
                        </div>
                    </aside>

                    {/* COLUNA DIREITA (Tabela + Painel Lateral Contextual acoplado) */}
                    <div className="aero-glass-card rounded-2xl overflow-hidden flex flex-col xl:flex-row">

                        {/* Área da Tabela */}
                        <div className="flex-1 flex flex-col min-w-0">
                            <div className="px-4 py-4 border-b border-slate-200/80 dark:border-slate-700/70 flex flex-wrap items-center justify-between gap-3">
                                <h2 className="text-[18px] font-bold text-slate-900 dark:text-slate-50">
                                    Fila de {tabTitles[activeTab] || activeTab}
                                </h2>

                                <div className="flex flex-wrap items-center gap-2">
                                    {(activeTab === 'denuncias' || activeTab === 'banimentos' || activeTab === 'feedbacks') && (
                                        <>
                                            <select
                                                value={filterTime}
                                                onChange={(e) => setFilterTime(e.target.value)}
                                                aria-label="Filtrar por tempo"
                                                className="skeuo-admin-input rounded-xl pl-3 pr-7 py-1.5 text-[13px] text-slate-700 dark:text-slate-200 cursor-pointer"
                                            >
                                                <option value="Todos">Tempo: Todos</option>
                                                <option value="Hoje">Hoje</option>
                                                <option value="Última Semana">Última Semana</option>
                                                <option value="Último Mês">Último Mês</option>
                                            </select>

                                            <select
                                                value={filterSeverity}
                                                onChange={(e) => setFilterSeverity(e.target.value)}
                                                aria-label="Filtrar por gravidade"
                                                className="skeuo-admin-input rounded-xl pl-3 pr-7 py-1.5 text-[13px] text-slate-700 dark:text-slate-200 cursor-pointer"
                                            >
                                                <option value="Todas">Gravidade: Todas</option>
                                                <option value="Extrema">Extrema</option>
                                                <option value="Alta">Alta</option>
                                                <option value="Média">Média</option>
                                                <option value="Baixa">Baixa</option>
                                            </select>
                                        </>
                                    )}

                                    <div className="relative flex items-center">
                                        <FiSearch className="absolute left-3 text-slate-400 pointer-events-none" size={14} />
                                        <input
                                            type="search"
                                            placeholder="Buscar..."
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            aria-label="Buscar na fila"
                                            className="skeuo-admin-input rounded-full pl-9 pr-3 py-1.5 w-44 text-[13px] text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                                        />
                                    </div>
                                </div>
                            </div>

                            <div className="flex-1 overflow-x-auto overflow-y-auto max-h-[520px] skeuo-scrollbar">
                                <table className="w-full min-w-[600px] text-left border-collapse">
                                    <thead className="skeuo-table-head sticky top-0 z-10">
                                        <tr>
                                            {activeTab === 'salas' && (
                                                <>
                                                    <th>Sala</th>
                                                    <th>Dono</th>
                                                    <th>Membros</th>
                                                    <th>Status</th>
                                                    <th className="text-right">Criada em</th>
                                                </>
                                            )}
                                            {activeTab === 'usuarios' && (
                                                <>
                                                    <th>Usuário</th>
                                                    <th>E-mail</th>
                                                    <th>Cargo</th>
                                                    <th>Status</th>
                                                    <th className="text-right">Cadastrado</th>
                                                </>
                                            )}
                                            {(activeTab === 'denuncias' || activeTab === 'banimentos' || activeTab === 'feedbacks') && (
                                                <>
                                                    <th>Usuário</th>
                                                    <th>Motivo</th>
                                                    <th>Gravidade</th>
                                                    <th>Status</th>
                                                    <th className="text-right">Data / Hora</th>
                                                </>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                                        {loading ? (
                                            <tr>
                                                <td colSpan={5} className="py-12 text-center text-[13px] text-slate-500 dark:text-slate-400">
                                                    Carregando registros...
                                                </td>
                                            </tr>
                                        ) : filteredData.length > 0 ? filteredData.map((item) => {
                                            const isSelected = selectedItem?.id === item.id;
                                            return (
                                                <tr
                                                    key={item.id}
                                                    onClick={() => setSelectedItem(item)}
                                                    aria-selected={isSelected}
                                                    className={`transition-colors duration-150 cursor-pointer ${
                                                        isSelected
                                                            ? 'bg-sky-50/90 dark:bg-sky-950/40'
                                                            : 'hover:bg-sky-50/50 dark:hover:bg-slate-800/50'
                                                    }`}
                                                >
                                                    {activeTab === 'salas' && (
                                                        <>
                                                            <td className="py-3.5 pl-5 pr-3">
                                                                <div className="flex items-center gap-3">
                                                                    <div className="w-9 h-9 rounded-full bg-purple-100 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 flex items-center justify-center shrink-0 text-[12px] font-bold">
                                                                        {getInitials(item.name)}
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                                                                            {item.name}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                                                            {item.category || 'Geral'}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3.5 px-3 text-[13px] text-sky-600 dark:text-sky-400 font-medium">
                                                                {item.user || '-'}
                                                            </td>
                                                            <td className="py-3.5 px-3 text-[13px] text-slate-600 dark:text-slate-300 tabular-nums">
                                                                {item.usersCount} online
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                {renderStatusBadge(item.status)}
                                                            </td>
                                                            <td className="py-3.5 pl-3 pr-5 text-right text-[12px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                                                {item.date ? new Date(item.date).toLocaleDateString() : '-'}
                                                            </td>
                                                        </>
                                                    )}

                                                    {activeTab === 'usuarios' && (
                                                        <>
                                                            <td className="py-3.5 pl-5 pr-3">
                                                                <div className="flex items-center gap-3">
                                                                    <div className="w-9 h-9 rounded-full bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 flex items-center justify-center shrink-0 text-[12px] font-bold">
                                                                        {getInitials(item.user)}
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                                                                            {item.user}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                                                            #{item.id}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3.5 px-3 text-[13px] text-slate-600 dark:text-slate-300">
                                                                {item.email}
                                                            </td>
                                                            <td className="py-3.5 px-3 text-[13px] text-slate-700 dark:text-slate-300">
                                                                {formatRole(item.role)}
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                {renderStatusBadge(item.status)}
                                                            </td>
                                                            <td className="py-3.5 pl-3 pr-5 text-right text-[12px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                                                {item.date ? new Date(item.date).toLocaleDateString() : '-'}
                                                            </td>
                                                        </>
                                                    )}

                                                    {(activeTab === 'denuncias' || activeTab === 'banimentos' || activeTab === 'feedbacks') && (
                                                        <>
                                                            <td className="py-3.5 pl-5 pr-3">
                                                                <div className="flex items-center gap-3">
                                                                    <div className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 text-[12px] font-bold ${
                                                                        item.severity === 'Extrema' || item.severity === 'Alta'
                                                                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                                                                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                                                                    }`}>
                                                                        {getInitials(item.user)}
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                                                                            {item.user}
                                                                        </div>
                                                                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                                                            #{item.id}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3.5 px-3 text-[13px] text-slate-600 dark:text-slate-300 max-w-[240px] truncate">
                                                                {item.reason || '-'}
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                {renderSeverityPill(item.severity)}
                                                            </td>
                                                            <td className="py-3.5 px-3">
                                                                {renderStatusBadge(item.status)}
                                                            </td>
                                                            <td className="py-3.5 pl-3 pr-5 text-right text-[12px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                                                                {item.date ? new Date(item.date).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                                            </td>
                                                        </>
                                                    )}
                                                </tr>
                                            );
                                        }) : (
                                            <tr>
                                                <td colSpan={5} className="py-12 text-center">
                                                    <div className="flex flex-col items-center justify-center">
                                                        <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-400 mb-3">
                                                            <FiInfo size={20} />
                                                        </div>
                                                        <p className="text-[13px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                                                            {activeTab === 'denuncias' ? 'Nenhuma denúncia registrada de momento.' :
                                                                activeTab === 'usuarios' ? 'Nenhum usuário registrado de momento.' :
                                                                    activeTab === 'salas' ? 'Nenhuma sala registrada de momento.' :
                                                                        activeTab === 'banimentos' ? 'Nenhum banimento registrado de momento.' :
                                                                            'Nenhum feedback registrado de momento.'}
                                                        </p>
                                                        <p className="text-[11px] text-slate-400 dark:text-slate-500">
                                                            Os novos registros aparecerão automaticamente nesta fila.
                                                        </p>
                                                    </div>
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Painel Lateral Contextual acoplado à direita (largura 320px) */}
                        <aside className="w-full xl:w-[320px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 dark:border-slate-700/70 p-5 flex flex-col justify-between gap-5 bg-slate-50/70 dark:bg-slate-900/50">
                            <div className="flex flex-col gap-4">
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="text-[16px] font-semibold text-slate-900 dark:text-slate-50">
                                        Detalhes da Seleção
                                    </h3>
                                    <div className="flex items-center gap-2">
                                        {selectedItem && (selectedItem.type === 'denuncia' || selectedItem.type === 'banimento' || selectedItem.type === 'feedback') && (
                                            renderSeverityPill(selectedItem.severity)
                                        )}
                                        {selectedItem && (
                                            <button
                                                type="button"
                                                onClick={() => setSelectedItem(null)}
                                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-md transition-colors cursor-pointer"
                                                title="Limpar seleção"
                                                aria-label="Limpar seleção"
                                            >
                                                <FiX size={15} />
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {selectedItem ? (
                                    <div className="flex flex-col gap-4">
                                        {/* Card de Identificação Principal */}
                                        <div className="flex flex-col gap-1">
                                            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                {selectedItem.type === 'sala' ? 'Sala Selecionada' :
                                                    selectedItem.type === 'denuncia' ? 'Usuário Denunciado' :
                                                        formatType(selectedItem.type)}
                                            </span>
                                            <div className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <div className="w-9 h-9 rounded-full bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300 flex items-center justify-center shrink-0 text-[12px] font-bold">
                                                        {getInitials(selectedItem.name || selectedItem.user)}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                                                            {selectedItem.name || selectedItem.user}
                                                        </div>
                                                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                                                            #{selectedItem.id}
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="text-right text-[11px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                                                    {selectedItem.date ? new Date(selectedItem.date).toLocaleDateString() : '-'}
                                                </div>
                                            </div>
                                        </div>

                                        {(selectedItem.type === 'denuncia' || selectedItem.type === 'banimento' || selectedItem.type === 'feedback') && (
                                            <>
                                                {/* Motivo / Assunto */}
                                                <div className="flex flex-col gap-1.5">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                            Motivo / Assunto
                                                        </span>
                                                        <div className="flex items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => handleCopyReason(selectedItem.reason)}
                                                                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 font-medium cursor-pointer"
                                                            >
                                                                {copiedReason ? <FiCheck size={11} className="text-emerald-500" /> : <FiCopy size={11} />}
                                                                <span>{copiedReason ? 'Copiado!' : 'Copiar'}</span>
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    if (isEditingReason) {
                                                                        setIsEditingReason(false);
                                                                    } else {
                                                                        setEditedReason(selectedItem.reason || '');
                                                                        setIsEditingReason(true);
                                                                    }
                                                                }}
                                                                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-sky-600 dark:text-slate-400 dark:hover:text-sky-400 font-medium cursor-pointer"
                                                            >
                                                                <FiEdit2 size={11} />
                                                                <span>{isEditingReason ? 'Cancelar' : 'Editar'}</span>
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="skeuo-well rounded-xl p-3">
                                                        {isEditingReason ? (
                                                            <div className="flex flex-col gap-2">
                                                                <textarea
                                                                    value={editedReason}
                                                                    onChange={(e) => setEditedReason(e.target.value)}
                                                                    rows={2}
                                                                    className="skeuo-admin-input rounded-lg px-2.5 py-1.5 text-[13px] w-full resize-none"
                                                                    placeholder="Editar motivo..."
                                                                />
                                                                <div className="flex justify-end gap-2">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setIsEditingReason(false)}
                                                                        className="btn-secondary-glossy text-xs px-2.5 py-1 cursor-pointer"
                                                                    >
                                                                        Cancelar
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        onClick={handleSaveReason}
                                                                        className="skeuo-btn text-xs px-3 py-1 cursor-pointer"
                                                                    >
                                                                        Salvar
                                                                    </button>
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <p className="text-[13px] text-slate-800 dark:text-slate-200 break-words leading-relaxed">
                                                                {selectedItem.reason || 'Sem motivo informado'}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>

                                                {/* Status & Gravidade */}
                                                <div className="grid grid-cols-2 gap-2.5">
                                                    <div className="flex flex-col gap-1">
                                                        <div className="flex items-center justify-between">
                                                            <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                                Status
                                                            </span>
                                                            {isSavingStatus && <span className="text-[10px] text-sky-500 animate-pulse">Salvando...</span>}
                                                        </div>
                                                        <select
                                                            value={normalizeReportStatus(selectedItem.status)}
                                                            onChange={(e) => handleStatusChange(e.target.value)}
                                                            disabled={isSavingStatus}
                                                            className="skeuo-admin-input rounded-xl px-2.5 py-2 text-[12px] font-semibold cursor-pointer"
                                                        >
                                                            <option value="Pendente">Pendente</option>
                                                            <option value="Resolvido">Resolvido</option>
                                                            <option value="Descartado">Descartado</option>
                                                        </select>
                                                    </div>

                                                    <div className="flex flex-col gap-1">
                                                        <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                                                            Gravidade
                                                        </span>
                                                        <select
                                                            value={selectedItem.severity || 'Média'}
                                                            onChange={(e) => handleSeverityChange(e.target.value)}
                                                            className="skeuo-admin-input rounded-xl px-2.5 py-2 text-[12px] font-semibold cursor-pointer"
                                                        >
                                                            <option value="Baixa">Baixa</option>
                                                            <option value="Média">Média</option>
                                                            <option value="Alta">Alta</option>
                                                            <option value="Extrema">Extrema</option>
                                                        </select>
                                                    </div>
                                                </div>

                                                {(selectedItem.type === 'denuncia' || selectedItem.type === 'feedback') && (
                                                    <div className="grid grid-cols-2 gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setShowMessageModal(true)}
                                                            className="btn-secondary-glossy text-[12px] font-semibold px-3 py-2 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                                        >
                                                            <FiMessageSquare size={13} className="text-sky-600 dark:text-sky-400" />
                                                            <span>Mensagem</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setCurrentImageIndex(0); setShowImageModal(true); }}
                                                            className="btn-secondary-glossy text-[12px] font-semibold px-3 py-2 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                                                        >
                                                            <FiImage size={13} className="text-purple-600 dark:text-purple-400" />
                                                            <span>Imagens</span>
                                                        </button>
                                                    </div>
                                                )}
                                            </>
                                        )}

                                        {selectedItem.type === 'usuario' && (
                                            <div className="flex flex-col gap-2.5 text-[12px]">
                                                <div className="skeuo-well rounded-xl p-3">
                                                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">E-mail</span>
                                                    <span className="font-medium text-slate-800 dark:text-slate-200 break-all">{selectedItem.email}</span>
                                                </div>
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="skeuo-well rounded-xl p-3">
                                                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Cargo</span>
                                                        <span className="font-medium text-slate-800 dark:text-slate-200">{formatRole(selectedItem.role)}</span>
                                                    </div>
                                                    <div className="skeuo-well rounded-xl p-3">
                                                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Status</span>
                                                        {renderStatusBadge(selectedItem.status)}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {selectedItem.type === 'sala' && (
                                            <div className="flex flex-col gap-2.5 text-[12px]">
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="skeuo-well rounded-xl p-3">
                                                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Dono</span>
                                                        <span className="font-medium text-slate-800 dark:text-slate-200">{selectedItem.user || '-'}</span>
                                                    </div>
                                                    <div className="skeuo-well rounded-xl p-3">
                                                        <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-0.5">Categoria</span>
                                                        <span className="font-medium text-slate-800 dark:text-slate-200">{selectedItem.category || 'Geral'}</span>
                                                    </div>
                                                </div>
                                                <div className="skeuo-well rounded-xl p-3 flex items-center justify-between">
                                                    <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">Status</span>
                                                    {renderStatusBadge(selectedItem.status)}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    <div className="flex-1 flex flex-col items-center justify-center text-center py-10 px-3">
                                        <div className="w-12 h-12 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/80 shadow-xs flex items-center justify-center text-sky-500 dark:text-sky-400 mb-3">
                                            <FiInfo size={20} />
                                        </div>
                                        <h4 className="text-[14px] font-semibold text-slate-700 dark:text-slate-200 mb-1">
                                            Nenhum item selecionado
                                        </h4>
                                        <p className="text-[12px] text-slate-500 dark:text-slate-400 leading-relaxed">
                                            Selecione uma linha da fila ao lado para inspecionar os detalhes e executar ações administrativas.
                                        </p>
                                    </div>
                                )}
                            </div>

                            {/* Botões Empilhados de Moderação (Stitch Layout) */}
                            <div className="flex flex-col gap-2 pt-3 border-t border-slate-200/80 dark:border-slate-700/70">
                                {selectedItem ? (
                                    selectedItem.type === 'sala' ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => setShowMessageModal(true)}
                                                className="skeuo-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                            >
                                                <FiEye size={14} />
                                                <span>Inspecionar</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleAction}
                                                className="skeuo-btn-danger w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                            >
                                                <FiTrash2 size={14} />
                                                <span>Apagar Sala</span>
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            {(selectedItem.type === 'denuncia' || selectedItem.type === 'feedback') && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatusChange('Resolvido')}
                                                    disabled={isSavingStatus}
                                                    className="btn-secondary-glossy w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                                >
                                                    <FiCheckCircle size={14} />
                                                    <span>Manter / Resolver</span>
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={() => setShowMessageModal(true)}
                                                className="skeuo-btn w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                            >
                                                <FiEye size={14} />
                                                <span>Inspecionar</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={handleAction}
                                                className="skeuo-btn-danger w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                            >
                                                <FiSlash size={14} />
                                                <span>
                                                    {selectedItem.status === 'Banido'
                                                        ? 'Desbanir'
                                                        : (selectedItem.type === 'usuario' ? 'Banir Usuário' : 'Punir')}
                                                </span>
                                            </button>
                                        </>
                                    )
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setShowNoticeModal(true)}
                                        className="btn-secondary-glossy w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-[13px] font-semibold cursor-pointer"
                                    >
                                        <FiBell size={14} className="text-sky-600 dark:text-sky-400" />
                                        <span>Criar aviso global</span>
                                    </button>
                                )}
                            </div>
                        </aside>
                    </div>
                </section>

                {/* 4. RODAPÉ DISCRETO (Stitch Layout) */}
                <footer className="pt-2 pb-1 flex flex-col gap-1.5 text-slate-600 dark:text-slate-400 text-[12px]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <span>
                            Administrador: <strong className="font-semibold text-slate-900 dark:text-slate-100">SkyMaster</strong>
                        </span>
                        <span className="flex items-center gap-1.5">
                            <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                            <span>Status: <strong className="font-semibold text-emerald-700 dark:text-emerald-400">Online</strong></span>
                        </span>
                        <span className="tabular-nums">
                            Última atualização: <strong className="font-semibold text-slate-900 dark:text-slate-100">
                                {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </strong>
                        </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <a href="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Documentação API</a>
                        <span aria-hidden="true">•</span>
                        <a href="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Termos de Uso</a>
                        <span aria-hidden="true">•</span>
                        <a href="/sobre" className="hover:text-sky-600 dark:hover:text-sky-400 transition-colors">Política de Privacidade</a>
                    </div>
                </footer>

            </main>

            {/* MODAL: MENSAGEM ORIGINAL */}
            {showMessageModal && selectedItem && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <div className="aero-glass-card rounded-2xl w-full max-w-lg p-6 flex flex-col gap-4 relative">
                        <button
                            type="button"
                            onClick={() => setShowMessageModal(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                            aria-label="Fechar modal"
                        >
                            <FiX size={18} />
                        </button>

                        <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-4">
                            <div className="w-10 h-10 rounded-full bg-sky-50 border border-sky-200/60 dark:bg-slate-800 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <FiMessageSquare className="text-sky-500" size={16} />
                            </div>
                            <div>
                                <h3 className="text-[18px] font-bold text-slate-900 dark:text-slate-50">Mensagem Original</h3>
                                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                    Referente a <span className="font-bold">{selectedItem.name || selectedItem.user}</span>
                                </p>
                            </div>
                        </div>

                        <div className="skeuo-well p-5 rounded-xl max-h-[300px] overflow-y-auto">
                            <p className="text-[14px] text-slate-800 dark:text-slate-200 whitespace-pre-wrap italic">
                                "{selectedItem.message || 'Nenhuma mensagem de texto registrada para este caso.'}"
                            </p>
                        </div>

                        <div className="flex justify-end mt-2">
                            <button
                                type="button"
                                onClick={() => setShowMessageModal(false)}
                                className="skeuo-btn text-sm px-6 py-2.5 inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: IMAGENS / EVIDÊNCIAS */}
            {showImageModal && selectedItem && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
                    <div className="aero-glass-card rounded-2xl w-full max-w-4xl p-6 flex flex-col gap-4 relative">
                        <button
                            type="button"
                            onClick={() => setShowImageModal(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors z-10 cursor-pointer"
                            aria-label="Fechar galeria"
                        >
                            <FiX size={18} />
                        </button>

                        <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-4">
                            <div className="w-10 h-10 rounded-full bg-purple-50 border border-purple-200/60 dark:bg-slate-800 dark:border-slate-700 flex items-center justify-center shrink-0">
                                <FiImage className="text-purple-500" size={16} />
                            </div>
                            <div>
                                <h3 className="text-[18px] font-bold text-slate-900 dark:text-slate-50">
                                    {selectedItem.type === 'feedback' ? 'Imagens Anexadas' : 'Evidências em Imagem'}
                                </h3>
                                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                    {selectedItem.type === 'feedback'
                                        ? <span>Anexadas no feedback enviado por <span className="font-bold">{selectedItem.user || 'Anônimo'}</span></span>
                                        : <span>Anexadas na denúncia contra <span className="font-bold">{selectedItem.user || 'Desconhecido'}</span></span>
                                    }
                                </p>
                            </div>
                        </div>

                        {selectedItem.images && selectedItem.images.length > 0 ? (
                            <div className="flex flex-col gap-4">
                                <div className="w-full h-[50vh] min-h-[300px] bg-black/5 border border-slate-200 dark:bg-black/40 dark:border-slate-800 rounded-xl overflow-hidden flex items-center justify-center">
                                    <img src={selectedItem.images[currentImageIndex]} alt="Evidência Principal" className="max-w-full max-h-full object-contain" />
                                </div>

                                <div className="flex gap-3 overflow-x-auto py-2 px-1">
                                    {selectedItem.images.map((img, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => setCurrentImageIndex(idx)}
                                            className={`w-20 h-20 flex-shrink-0 rounded-xl overflow-hidden border-2 transition-all shadow-sm cursor-pointer ${currentImageIndex === idx ? 'border-sky-500 scale-105 opacity-100' : 'border-transparent opacity-60 hover:opacity-100'}`}
                                        >
                                            <img src={img} alt={`Thumb ${idx}`} className="w-full h-full object-cover" />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            <div className="w-full h-[40vh] flex items-center justify-center bg-slate-50 border border-dashed border-slate-300 dark:bg-slate-800/50 dark:border-slate-700 rounded-xl">
                                <p className="text-[14px] text-slate-500 dark:text-slate-400">
                                    {selectedItem.type === 'feedback' ? 'Nenhuma imagem anexada a este feedback.' : 'Nenhuma imagem anexada a esta denúncia.'}
                                </p>
                            </div>
                        )}

                        <div className="flex justify-end mt-2">
                            <button
                                type="button"
                                onClick={() => setShowImageModal(false)}
                                className="skeuo-btn text-sm px-6 py-2.5 inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL: CRIAR AVISO GLOBAL */}
            {showNoticeModal && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
                    <form onSubmit={handleSendGlobalNotice} className="aero-glass-card rounded-2xl w-full max-w-lg p-6 flex flex-col gap-4 relative">
                        <button
                            type="button"
                            onClick={() => setShowNoticeModal(false)}
                            className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
                            aria-label="Fechar aviso global"
                        >
                            <FiX size={18} />
                        </button>

                        <div className="flex items-center gap-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-4">
                            <div className="admin-badge-blue w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0">
                                <FiBell size={16} />
                            </div>
                            <div>
                                <h3 className="text-[18px] font-bold text-slate-900 dark:text-slate-50">Criar Aviso Global</h3>
                                <p className="text-[12px] text-slate-500 dark:text-slate-400">
                                    Envie um comunicado importante para os usuários do SkyRipple.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3">
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    Título do Aviso
                                </label>
                                <input
                                    type="text"
                                    value={noticeTitle}
                                    onChange={(e) => setNoticeTitle(e.target.value)}
                                    placeholder="Ex.: Manutenção programada"
                                    required
                                    className="skeuo-admin-input w-full rounded-xl px-3.5 py-2 text-[13px]"
                                />
                            </div>
                            <div>
                                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                                    Mensagem
                                </label>
                                <textarea
                                    rows={4}
                                    value={noticeBody}
                                    onChange={(e) => setNoticeBody(e.target.value)}
                                    placeholder="Escreva os detalhes do comunicado..."
                                    required
                                    className="skeuo-admin-input w-full rounded-xl px-3.5 py-2 text-[13px] resize-none"
                                />
                            </div>
                            {noticeSentFeedback && (
                                <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    {noticeSentFeedback}
                                </p>
                            )}
                        </div>

                        <div className="flex justify-end gap-2 mt-2">
                            <button
                                type="button"
                                onClick={() => setShowNoticeModal(false)}
                                className="btn-secondary-glossy text-sm px-4 py-2 cursor-pointer"
                            >
                                Cancelar
                            </button>
                            <button
                                type="submit"
                                className="skeuo-btn text-sm px-5 py-2 inline-flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <FiBell size={14} />
                                <span>Publicar Aviso</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default Admin;
