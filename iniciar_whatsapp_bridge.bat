@echo off
chcp 65001 > nul
title PORTAL COP REDE - PONTE WHATSAPP OUTBOX (5s)

cd /d "%~dp0"

echo ====================================================================
echo             PORTAL COP REDE - INTEGRACAO WHATSAPP
echo       PONTE AUTOMATICA SUPABASE OUTBOX -^> EVOLUTION API (5s)
echo ====================================================================
echo.
echo [INFO] Diretorio de execucao: %CD%
echo [INFO] Envia automaticamente movimentacoes do Railway e Local.
echo [INFO] Pressione CTRL+C a qualquer momento para pausar/encerrar.
echo.
echo Iniciando ponte WhatsApp...
echo --------------------------------------------------------------------

npm run whatsapp-bridge

echo.
echo --------------------------------------------------------------------
echo [INFO] Ponte WhatsApp finalizada.
pause
