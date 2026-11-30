@echo off
chcp 65001 > nul
title PORTAL COP REDE - MONITORAMENTO DE BANCO DE DADOS (10s)

cd /d "%~dp0"

echo ====================================================================
echo             PORTAL COP REDE - CENTRAL DE SOLICITACOES
echo         SERVICO DE MONITORAMENTO EM TEMPO REAL DO BANCO (10s)
echo ====================================================================
echo.
echo [INFO] Diretorio de execucao: %CD%
echo [INFO] Pressione CTRL+C a qualquer momento para pausar/encerrar.
echo.
echo Iniciando o monitor...
echo --------------------------------------------------------------------

npm run monitor

echo.
echo --------------------------------------------------------------------
echo [INFO] Servico de monitoramento finalizado.
pause
