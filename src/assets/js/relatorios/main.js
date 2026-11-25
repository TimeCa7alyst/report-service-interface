import {
    buscarDadosAnalise,
    baixarArquivoAnalise
} from "./api.js";

import {
    exibirAlerta,
    inicializarTelaAnalise,
    obterFiltrosAtivos,
    limparCamposFiltros,
    renderizarResultadosAnalise
} from "./interface.js";

let formatoSelecionado = "pdf";

const AUTH_BASE_URL = "http://localhost:5500/auth-service-interface";
const LOGIN_URL = `${AUTH_BASE_URL}/login.html`;
const FORBIDDEN_URL = `${AUTH_BASE_URL}/403-Forbidden.html`;

document.addEventListener("DOMContentLoaded", async () => {
    if (!verificarAcessoAdmin()) return;

    inicializarTema();
    preencherPerfilSidebar();

    const templateAtual = document.body.dataset.analise;

    document.getElementById("btn-logout")?.addEventListener("click", () => {
        document.cookie = "jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
        localStorage.removeItem("token");
        sessionStorage.clear();
        window.location.replace(LOGIN_URL);
    });

    if (templateAtual) {
        inicializarTelaAnalise(templateAtual);
        await carregarDados(templateAtual);

        document.getElementById("filtros-container")?.addEventListener("click", async (e) => {
            if (e.target.closest("#btn-aplicar-filtros")) {
                await carregarDados(templateAtual);
            } else if (e.target.closest("#btn-limpar-filtros")) {
                limparCamposFiltros();
                await carregarDados(templateAtual);
            }
        });

        const btnToggle = document.getElementById("btn-export-dropdown");
        const dropdownMenu = document.getElementById("export-dropdown-menu");
        const btnExecutar = document.getElementById("btn-export-executar");
        const btnLabel = document.getElementById("export-btn-label");

        btnToggle?.addEventListener("click", (e) => {
            e.stopPropagation();
            dropdownMenu?.classList.toggle("open");
        });

        dropdownMenu?.querySelectorAll(".export-option").forEach(option => {
            option.addEventListener("click", () => {
                formatoSelecionado = option.dataset.formato;
                btnLabel.textContent = formatoSelecionado === "excel"
                    ? "EXPORTAR (.XLSX)"
                    : "EXPORTAR (PDF)";

                dropdownMenu.querySelectorAll(".export-option").forEach(opt => {
                    const isSelected = opt.dataset.formato === formatoSelecionado;
                    opt.classList.toggle("selected", isSelected);
                    const icon = opt.querySelector(".check-icon");
                    if (icon) icon.style.visibility = isSelected ? "visible" : "hidden";
                });

                dropdownMenu.classList.remove("open");
            });
        });

        document.addEventListener("click", () => {
            dropdownMenu?.classList.remove("open");
        });

        btnExecutar?.addEventListener("click", async () => {
            try {
                const filtros = obterFiltrosAtivos();
                await baixarArquivoAnalise(templateAtual, formatoSelecionado, filtros);
                exibirAlerta(`Arquivo ${formatoSelecionado === "excel" ? ".XLSX" : ".PDF"} exportado com sucesso!`, "success");
            } catch (error) {
                exibirAlerta(error.message);
            }
        });
    }
});

function inicializarTema() {
    const themeToggleBtn = document.getElementById("theme-toggle");
    const iconMoon = document.getElementById("icon-moon");
    const iconSun = document.getElementById("icon-sun");

    function atualizarIconesTema(theme) {
        if (!iconMoon || !iconSun) return;
        iconMoon.style.display = theme === "dark" ? "none" : "block";
        iconSun.style.display = theme === "dark" ? "block" : "none";
    }

    atualizarIconesTema(document.documentElement.getAttribute("data-theme") || "light");

    themeToggleBtn?.addEventListener("click", () => {
        const currentTheme = document.documentElement.getAttribute("data-theme");
        const newTheme = currentTheme === "dark" ? "light" : "dark";

        document.documentElement.setAttribute("data-theme", newTheme);
        localStorage.setItem("theme", newTheme);
        atualizarIconesTema(newTheme);
    });
}

function preencherPerfilSidebar() {
    const cookie = document.cookie.split("; ").find(row => row.startsWith("jwt_token="));
    if (!cookie) return;

    try {
        const token = cookie.split("=")[1];
        const payload = JSON.parse(atob(token.split(".")[1]));

        const email = payload.sub || payload.email || "usuario@acrillservice.com";
        const roles = Array.isArray(payload.roles) ? payload.roles : [];
        const rolePrincipal = roles.length > 0
            ? (typeof roles[0] === "object" ? (roles[0].name ?? roles[0].authority) : String(roles[0])).replace(/^ROLE_/i, "")
            : "ADMIN";

        const avatarEl = document.getElementById("sidebar-user-avatar");
        const emailEl = document.getElementById("sidebar-user-email");
        const roleEl = document.getElementById("sidebar-user-role");

        if (avatarEl) avatarEl.textContent = email.charAt(0).toUpperCase();
        if (emailEl) {
            emailEl.textContent = email;
            emailEl.title = email;
        }
        if (roleEl) roleEl.textContent = rolePrincipal.toUpperCase();
    } catch (_) {
    }
}

async function carregarDados(templateId) {
    try {
        const filtros = obterFiltrosAtivos();
        const resposta = await buscarDadosAnalise(templateId, filtros);
        renderizarResultadosAnalise(templateId, resposta);
    } catch (error) {
        exibirAlerta(error.message);
    }
}

function verificarAcessoAdmin() {
    const cookie = document.cookie.split("; ").find(row => row.startsWith("jwt_token="));
    if (!cookie) {
        window.location.replace(LOGIN_URL);
        return false;
    }

    try {
        const token = cookie.split("=")[1];
        const payload = JSON.parse(atob(token.split(".")[1]));

        const agoraEmSegundos = Math.floor(Date.now() / 1000);
        if (payload.exp && payload.exp < agoraEmSegundos) {
            document.cookie = "jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
            window.location.replace(LOGIN_URL);
            return false;
        }

        const roles = Array.isArray(payload.roles) ? payload.roles : [];
        const isAdmin = roles.some(r => {
            const roleName = (typeof r === "object" ? (r.name ?? r.authority) : String(r))
                .replace(/^ROLE_/i, "")
                .toUpperCase();
            return roleName === "ADMIN" || roleName === "SYSADMIN";
        });

        if (!isAdmin) {
            window.location.replace(FORBIDDEN_URL);
            return false;
        }

        return true;
    } catch (e) {
        document.cookie = "jwt_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 UTC;";
        window.location.replace(LOGIN_URL);
        return false;
    }
}