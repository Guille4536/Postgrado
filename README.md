# Control de Estudios · Postgrado UCV

Micro app (HTML/CSS/JS puro, sin dependencias) para preparar la prueba de conocimientos de los
Cursos de Postgrado Clínicos de la UCV. Cubre los **273 temas** del temario oficial, organizados
por área y sistema.

## Usar
Abre `index.html` en el navegador o sírvela como sitio estático (`python3 -m http.server`).
En el celular puedes "Agregar a pantalla de inicio" (PWA, funciona offline).
Los datos se guardan en el navegador (localStorage); usa **Método → Exportar** para respaldar.

## Qué incluye
- **Temario** por área → sistema → tema, con búsqueda y filtros (sin ver, vencidos, en repaso, dominados, ⭐).
- **Repaso espaciado** (SM-2 adaptado: 1 → 3 → 7 → ~17 → ~40 días…), sin programar nada después de la fecha del examen.
- **Recuerdo activo**: blurting guiado por preguntas según el tipo de tema + tarjetas propias (pregunta/respuesta).
- **Repaso intercalado** (mezcla de áreas), práctica libre y detección de puntos débiles.
- **Plan** según fecha del examen: temas nuevos/día necesarios y fase final solo de repaso.
- **Pomodoro** con registro de minutos, racha y mapa de actividad.
- Notas por tema y checklist de estrategias (resumen, Feynman, casos clínicos…).
