import React from 'react';
import { Link } from 'react-router-dom';
import { FaCog } from 'react-icons/fa';
import { useChatSettings } from '../context/ChatSettingsContext';

const ChatQuickSettings = () => {
    const { enterToSend, soundEnabled, showTimestamps, toggleSetting } = useChatSettings();

    return (
        <div className="pt-2">
            <div className="text-[11px] mb-2 ml-2 font-bold text-[#86868b] dark:text-[#94a3b8] uppercase tracking-widest">
                Ajustes Rápidos
            </div>
            <div className="skeuo-well p-3 rounded-2xl flex flex-col gap-2.5 border border-slate-200/80 dark:border-slate-700/60">
                <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Enter envia</span>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(enterToSend)}
                        onClick={() => toggleSetting('enterToSend')}
                        className={`w-9 h-5 rounded-full relative flex items-center px-0.5 transition-colors cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            enterToSend
                                ? 'bg-sky-500 border-sky-400 shadow-[inset_0_1px_2px_rgba(0,0,0,0.2)]'
                                : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 shadow-inner'
                        }`}
                        title="Pressionar Enter para enviar mensagem"
                        aria-label="Alternar Enter para enviar"
                    >
                        <div
                            className={`pointer-events-none w-4 h-4 rounded-full bg-white shadow-md transition-transform ${
                                enterToSend ? 'translate-x-4' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Sons</span>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(soundEnabled)}
                        onClick={() => toggleSetting('soundEnabled')}
                        className={`w-9 h-5 rounded-full relative flex items-center px-0.5 transition-colors cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            soundEnabled
                                ? 'bg-sky-500 border-sky-400 shadow-[inset_0_1px_2px_rgba(0,0,0,0.2)]'
                                : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 shadow-inner'
                        }`}
                        title="Tocar sons de notificações"
                        aria-label="Alternar sons de notificações"
                    >
                        <div
                            className={`pointer-events-none w-4 h-4 rounded-full bg-white shadow-md transition-transform ${
                                soundEnabled ? 'translate-x-4' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">Horários</span>
                    <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(showTimestamps)}
                        onClick={() => toggleSetting('showTimestamps')}
                        className={`w-9 h-5 rounded-full relative flex items-center px-0.5 transition-colors cursor-pointer border focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            showTimestamps
                                ? 'bg-sky-500 border-sky-400 shadow-[inset_0_1px_2px_rgba(0,0,0,0.2)]'
                                : 'bg-slate-200 dark:bg-slate-700 border-slate-300 dark:border-slate-600 shadow-inner'
                        }`}
                        title="Exibir horário das mensagens"
                        aria-label="Alternar exibição de horários"
                    >
                        <div
                            className={`pointer-events-none w-4 h-4 rounded-full bg-white shadow-md transition-transform ${
                                showTimestamps ? 'translate-x-4' : 'translate-x-0'
                            }`}
                        />
                    </button>
                </div>

                <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-700/50 mt-0.5">
                    <Link
                        to="/settings"
                        className="btn-secondary-glossy w-full py-2 px-2.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer shadow-xs hover:text-sky-600 dark:hover:text-sky-400 transition-colors"
                    >
                        <FaCog size={12} className="text-sky-500" />
                        Mais Configurações
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default ChatQuickSettings;
