AGENTS.md
Guía operativa para agentes de código (Claude Code, Cursor, Copilot, etc.) que trabajen en el proyecto ViñoPlastic. Léela completa antes de generar o modificar código. El documento de referencia visual completo vive en design.md.

Importante leer las skill de .agents / .claude / .codex , segun aplique al modelo de IA en uso.

1. Contexto del proyecto
ViñoPlastic es una aplicación web interna (workspace autenticado) construida sobre el sistema Planta documentado en design.md, adaptado a Material 3 Expressive en forma, movimiento y color tonal, sin pills y sin cambiar la tipografía. No tiene superficie de marketing.

Workspace: panel con sidebar, header sticky, data grids, formularios y evaluaciones. Ofrece las paletas clara y oscura definidas abajo; conserva sus colores semánticos para acciones y estados.

Material 3 Expressive, adaptado:
- Forma: escala de 5 radios (0 divisores · 4 marcas · 8 controles · 12 tarjetas/paneles/menús · full solo avatares/switch/radio); los controles cambian de forma al presionarse (8px → 4px). Nunca pill en botones, badges ni navegación.
- Movimiento: resortes de M3 (espacial rápido 800/0.6, normal 380/0.8) en lib/motion.ts y --motion-ease-spring*.
- Color: contenedor tonal (--primary-container) para el botón secondary. Lo seleccionado (ruta activa, espacio actual en su menú, apartado activo) usa la selección elevada (.ui-seleccion: relleno de tarjeta, hairline, sombra de tarjeta y canto inferior; texto en text-primary-text).
- Tipografía y elevación: IBM Plex Sans (base) y Source Sans 3 (alternativa), pesos 400/500/600, hairline + sombra floating.

Override aplicado en ViñoPlastic: la aplicación tiene paletas de tema claro y oscuro. Paleta Planta (identidad de la marca): lienzo frío claro (#f6f8f9), tarjetas casi blancas (#fcfdfd), bordes con un toque azul (#d0dae2) y tinta grafito azulada en claro; grafito casi neutro en oscuro; nunca blanco ni negro puro. En claro nunca tintes cálidos: se leen amarillos; los grises (secondary, muted, input) llevan el mismo tono frío del lienzo, porque un gris neutro junto a él se lee amarillento. En oscuro los neutros quedan en 2% de saturación: más tinte se ve azul. El --primary es el navy de ViñoPlastic: #0b2c6b en claro y su versión clara #9db8f2 en oscuro; acciones y estados seleccionados usan ese token. El cian de la marca (--ring) es solo para foco y selección de texto.
La preferencia de tema admite claro, oscuro y sistema. Sistema sigue la preferencia de color del dispositivo y se aplica antes de hidratar; si cambia mientras está seleccionado, la interfaz se actualiza sin reemplazar esa preferencia.

2. Stack esperado
Asume y respeta lo siguiente (verifica en package.json antes de introducir algo distinto):

Next.js (App Router) + React + TypeScript

Tailwind CSS con tokens mapeados en tailwind.config.ts / globals.css vía CSS variables

IBM Plex Sans (SIL Open Font License) es la fuente base; Source Sans 3 (SIL OFL) es la alternativa de Ajustes › Apariencia y solo se descarga si se elige. Ambas se cargan con next/font/google en lib/fonts.ts, que las descarga al compilar y las sirve desde la app

Pesos en pantalla: texto normal 400, labels 500 y títulos 600 (énfasis dentro de texto: font-semibold; nunca font-bold). El 700 se carga solo para las negritas de los formatos impresos.

Inter autohospedada (SIL Open Font License) se reserva para formatos imprimibles y PDF; la interfaz usa IBM Plex Sans (o Source Sans 3 si se elige).

Componentes UI tipo shadcn/ui permitidos, pero re-estilizados con los tokens de este archivo

Iconografía: lucide-react (línea fina, coherente con la tinta grafito de Planta)

Si el proyecto difiere de esto, pregunta antes de añadir dependencias nuevas.

3. Tokens (valores canónicos)
3.1 Color
css
/* Tema claro (Planta: lienzo frío claro, tarjetas casi blancas, bordes y hover con toque azul) */
--background:        #f6f8f9;
--foreground:        #0f1419;
--card:              #fcfdfd;
--popover:           #fcfdfd;
--primary:           #0b2c6b;   /* navy de ViñoPlastic */
--primary-foreground:#ffffff;
--primary-text:      #1c4a9c;   /* navy como texto o ícono: usa text-primary-text, nunca text-primary */
--primary-container: color-mix(primary 12%, card);   /* tonal M3: bg-primary-container + text-primary-text; hover al 15% */
--secondary:         #d8dbdf;
--muted:             #e2e6e9;
--muted-foreground:  #434a51;
--row-hover:         color-mix(muted 55%, card);   /* único hover del sistema */
--destructive:       #a82116;
--border:            #d0dae2;   /* hairline de tarjetas y divisores (decorativo) */
--input:             #788087;   /* borde de campos: 3:1 (WCAG 1.4.11) */
--ring:              #0086bb;   /* cian de la marca: foco y selección de texto, 3:1 o más */
--sidebar:           var(--background);
--chart-1:           #0e7c71;   /* Turquesa (12 tonos exclusivos de gráficas, >= 4.5:1 AA) */
--chart-2:           #603acb;   /* Violeta */
--chart-3:           #836b0b;   /* Ocre */
--chart-4:           #b8235f;   /* Frambuesa */
--chart-5:           #53741b;   /* Oliva */
--chart-6:           #3846bc;   /* Índigo */
--chart-7:           #0f7185;   /* Petróleo */
--chart-8:           #a531a1;   /* Orquídea */
--chart-9:           #31722c;   /* Musgo */
--chart-10:          #8636b5;   /* Amatista */
--chart-11:          #b22483;   /* Fucsia */
--chart-12:          #7d5731;   /* Bronce */
--success:           #116338;
--warning:           #f5a623;
--warning-deep:      #8f3e0e;
--info:              #0a5b8d;

/* Tema oscuro (Planta de noche: grafito neutro) */
--background:        #131314;
--foreground:        #e9eaeb;
--card:              #1d1d1e;
--popover:           #232324;
--primary:           #9db8f2;   /* navy de la marca aclarado para leerse en oscuro */
--primary-foreground:#131314;
--primary-text:      #a9c1ee;
--primary-container: color-mix(primary 16%, card);   /* hover al 20% */
--secondary:         #2c2d2e;
--muted:             #242526;
--muted-foreground:  #b7b8ba;
--row-hover:         color-mix(secondary 70%, card);
--destructive:       #f79d95;
--border:            #3b3c3d;
--input:             #6f7174;
--ring:              #2bb7ee;   /* cian de la marca */
--sidebar:           var(--background);
--chart-1:           #41d2c4;
--chart-2:           #a488f2;
--chart-3:           #e7c640;
--chart-4:           #ee77a7;
--chart-5:           #a0ce50;
--chart-6:           #818cee;
--chart-7:           #40c3dd;
--chart-8:           #e580e2;
--chart-9:           #67c760;
--chart-10:          #c78aea;
--chart-11:          #ea75c3;
--chart-12:          #ca9968;
--success:           #47ca8b;
--warning-deep:      #f0a43e;
--info:              #6bbdeb;

/* Estados: solo destructive / warning / success (verde = aprobado/cerrado) / info; nunca primary.
   Texto de estado saturado, nunca pastel; badges opacos (sin tintes con transparencia). */
/* Sidebar: misma superficie que el fondo; sus tokens --sidebar-* apuntan a los del tema.
   Ruta activa: selección elevada (.ui-seleccion: relleno de tarjeta, hairline, sombra de tarjeta y canto inferior; texto en text-primary-text). */
3.2 Tipografía
Token	Size	Weight	Line Height	Letter Spacing	Uso
heading-xl	24→32px fluido (clamp)	600	1.25	-0.015em	Titular del login en pantalla grande, números de indicador
heading-lg	20→24px fluido (clamp)	600	1.333	-0.01em	Titular del login en móvil, títulos grandes, números de resumen
heading-md	20px	600	28px	-0.005em	Títulos de página y de tarjeta
label-sm	15px	500	22px	0	Labels fuertes, nav emphasis
eyebrow	13px	500	18px	0.05em	Rótulos de plano en mayúsculas: encabezados de tabla y columna, cajetín, etiquetas de indicador. Títulos de sección: SECTION_TITLE (label-sm); etiquetas chicas y grupos de menú: KICKER (body-sm muted), de components/ui/section-title.ts
body-lg	16px	400	24px	0	Solo campos de formulario en celular (iOS hace zoom bajo 16px); desde md pasan a body-md
body-md	15px	400	22px	0	Body default, nav, tablas
body-sm	13px	400	18px	0	Captions, metadata
button-md	15px	500	22px	0	Botones de la app
code	15px	400	22px	0	Código en IBM Plex Sans
Reglas tipográficas no negociables:

Headings en 600. Tracking negativo leve solo desde 24px (más negativo cuanto más grande); de 20px hacia abajo, 0. Usa solo los tokens de la escala: nada de text-xs/sm/base/lg/xl, text-[Npx] ni tamaños en línea, y nada por debajo de 13px. Body y labels van 1px arriba de 12/14/16 y esa escala se conserva con IBM Plex Sans.

Body siempre 400, sin tracking.

No existe peso 300 ni 800/900, ni itálicas. No los uses.

IBM Plex Sans es la familia tipográfica de la interfaz, incluido el código (Source Sans 3 como opción). Los formatos imprimibles y PDF usan Inter.

Valores fijos: nada escrito a mano si ya tiene fuente única.
- Rutas: lib/workspace-paths.ts (*_PATH), lib/navigation.ts (HOME_PATH, ASSIGNMENTS_PATH…) y DESEMPENO.routes; nunca "/plantilla" suelto, también en permisos, menú y asistente.
- Breakpoints en JS: SM_QUERY, DESKTOP_QUERY, LG_QUERY, XL_QUERY, REDUCED_MOTION_QUERY y DARK_SCHEME_QUERY (lib/hooks/useMediaQuery.ts), iguales a los de Tailwind.
- Capas: --z-flotante 40 · --z-superpuesto 50 (menús, popovers, diálogos, tooltips) · --z-aviso 60 · --z-capa 100 · --z-transicion 200 · --z-mantenimiento 300; z-10/z-20 solo para apilar dentro de una pieza.
- Tiempos: MOTION y SPRINGS (lib/motion.ts); MOTION.lento, latido y conteo para presentaciones, indicadores que se repiten y contadores.
- Empresa y zona horaria: lib/constants/company.ts (COMPANY_*, APP_TIME_ZONE).
Excepciones: pantalla de caída y error global (sin CSS), impresos y PDF, el modelo 3D de la rana, imágenes que se comparten y servicios externos.

3.3 Espaciado
Base 4px. Seis pasos, cada uno con su rol: 4 (ícono ↔ texto chico) · 8 (etiqueta ↔ campo, botones juntos) · 12 (dentro de una fila o franja) · 16 (entre campos y bloques de página) · 24 (entre secciones) · 32 (gutter de escritorio). Sin pasos mayores: no hay páginas de marketing. Fuera de la escala solo: medios pasos (2/6/10px) para alinear dentro de primitivas, geometría de íconos o viñetas, y pantallas completas vacías (guía, mantenimiento, errores, EmptyState). Grupos de campos en modal o ficha: 24px (gap-6 dense:gap-4), nunca 20px.

Interiores de card: --card-padding, 16px; 24px desde xl (16px en densidad compacta); ninguna tarjeta escribe su relleno a mano (p-3, p-4). Franja con línea inferior arriba de una tarjeta: CardHeader divided.

Íconos: 16px (size-4) junto a texto de 15px (controles, filas, menús, navegación); 14px (size-3.5) solo junto a texto de 13px (badges, fichas de filtro, metadatos). Las primitivas ya lo fijan.

Hover: un solo color en todo el sistema, bg-row-hover (--row-hover, sólido): filas, opciones de menú y Select, resalte con teclado, botones ghost y outline, fichas de filtro, apartados y filas de tabla clicables. No existe --accent; no uses hover:bg-muted, hover:bg-card ni opacidades (/60). Lo seleccionado es .ui-seleccion, no un hover.

Títulos de sección con conteo: SectionTitle con count (número atenuado).

Peso 500 solo en botones, títulos (SECTION_TITLE, título de fila) y la ruta activa; Badge y valores de RecordField van en 400. Encabezado y pie de tabla sin fondo; Badge dentro de una celda sin caja.

Botones: solo padding horizontal, altura por line-height (nunca vertical padding).

3.4 Radios (escala de 5 pasos en @theme de globals.css, sin pill)
Token	Valor	Clase	Uso
none	0	rounded-none	Divisores, subrayados de 2px, micro-celdas
mark	4px	rounded-sm	Marcas de 16px o menos: casillas, puntos de leyenda, barras de progreso, Kbd
control	8px	rounded-md	Botones, inputs, selects, badges, filas de navegación, ítems de menú, tooltips
control-pressed	4px	(automático)	Control presionado: cambio de forma con el resorte rápido (ui-press-morph)
card	12px	rounded-xl	Cards, menús, popovers, toasts, modales, paneles y la bandeja del workspace
full	9999px	rounded-full	Solo avatares circulares y controles circulares nativos (switch, radio)
No uses full ni pill en botones, badges ni navegación. No uses rounded-xs, rounded-lg, rounded sin sufijo ni rounded-(--radius-*).

3.5 Elevación
Nivel	Tratamiento	Uso
0 — Flat	1px solid var(--hairline), sin sombra	Inputs, divisores, barras de control, vacíos punteados
2 — Floating	--floating-shadow (brillo superior de 1px + 0 1px 2px 5% + 0 10px 24px -6px 8%) + hairline	Cards de contenido (primitiva Card), menús, modales, tooltips
No hay otro nivel. Una sombra más pesada que floating es un bug de diseño.

3.6 Layout
Contenedor centrado ~1200px con gutters.

Workspace autenticado: a todo lo ancho, sin max-width (solo los gutters del workspace).

Resumen de evaluación pendiente: max-width: 960px, centrado dentro del workspace.

Gutters del workspace: 16px móvil → 24px tablet → 32px laptop+. Aire vertical header–main (`--workspace-content-padding-y`, también abajo): 16px en todos los tamaños y densidades, lo mismo que separa las secciones de una página. Los paneles del header abiertos (Pregúntale, Avisos) se ven con .ui-seleccion, no con el hover.

Frame del workspace: la barra lateral es el panel de la máquina (`bg-background`); header y `main` forman una sola bandeja de trabajo apenas hundida (`--workspace-tray`, medio tono bajo el fondo: 3% hacia el texto en claro, 18% hacia el negro en oscuro, calculada con color-mix para seguir a los presets; en oscuro baja hacia el negro). En escritorio, `.workspace-frame` envuelve header y `main` con hairline de 1px (`--border`), radio de panel (`--radius-stage`, 12px como las tarjetas), sombra interior `--workspace-tray-shadow` y margen compacto `--workspace-stage-gap` (8px) arriba, a la derecha y abajo (y a la izquierda cuando no hay barra lateral: barra superior); borde, radio, relleno y sombra salen de una sola raíz, `.ui-bandeja`, que comparte el panel derecho; el header no tiene fondo propio y su hairline inferior (`--border`) siempre se ve y lo separa de main; mientras main tenga más contenido abajo, su borde inferior se desvanece 12px. El panel derecho (asistente, avisos) es otra bandeja igual con su encabezado y la misma hairline adentro. `main` es el único que hace scroll y las `Card` (`bg-card`, `--floating-shadow`) resaltan sobre la bandeja. En login se conserva un panel elevado `bg-card` con hairline de 1px y radio de tarjeta. En móvil no hay bandeja enmarcada: el header queda fijo arriba con su fondo y borde inferior, y main ocupa todo el ancho debajo.

Movimiento del workspace (se apaga con "reducir movimiento"): extrusión, la firma de movimiento de Planta, con resortes de M3 Expressive para lo que cambia de posición o forma (indicador de apartados, tolva del logo, menú táctil, cambio de forma al presionar; la barra lateral cambia de ancho con --motion-ease-out). El rebote corto de esos resortes es intencional: el aviso bounce-easing de impeccable detect sobre --motion-ease-spring es una excepción aprobada. El contenido de cada página entra con un corrimiento lateral corto (page-enter, 12px, --motion-layout-duration) y sus Cards se "extruyen" en cascada por orden de aparición en la página con un barrido de izquierda a derecha (card-enter, clip-path, --motion-layout-duration, 50ms entre cada una hasta la quinta), sin mover el layout. Al volver con atrás/adelante la página solo se funde, sin corrimiento ni cascada. Los modales que suben (hoja en celular, placement="bottom") lo hacen con el resorte espacial; el centrado de escritorio sube 8px mientras crece. Skeleton espera 150ms antes de asomarse y lo que llega en su lugar entra con un fundido corto (--motion-fast-duration). Las Cards clicables (Card interactive u onClick) se elevan al pasar el mouse (--floating-shadow-hover); las filas con onClick solo toman el hover de fila y el cursor de mano, sin sombra (ya están dentro de una Card). Carga y vacío de tablas: TableLoadingRows y TableEmptyRow de components/ui/table.tsx, nunca filas de esqueleto ni celdas "No hay…" a mano. En escritorio no hay barra lateral que plegar: la barra superior la reemplaza y el evaluador la tiene siempre abierta.

Reglas de movimiento: duraciones y curvas solo de tokens (--motion-* en CSS; MOTION y SPRINGS de lib/motion.ts en framer-motion, sin alias ni literales como [0.22, 1, 0.36, 1]); transiciones con propiedades explícitas, nunca transition-all. "Reducir movimiento" (sistema o Apariencia) se resuelve en un solo lugar: la regla global de globals.css para CSS y AppMotionConfig (components/app-transition.tsx) para framer-motion; no agregues motion-reduce:transition-none ni motion-reduce:animate-none.

Bienvenida en /login (components/login-shell.tsx, BrandLogo y estilos .brand-splash* en globals.css): una sola escena continua sobre WorkspaceBackdrop. El logo de ViñoPlastic se arma al centro en ~1.5s (tolva con --motion-ease-spring, tornillo en cascada, cilindro que se dibuja, boquilla y texto con --motion-ease-out), pausa 280ms y luego se desliza con el resorte espacial (SPRINGS.sheet, layout="position") hacia la columna izquierda en escritorio mientras entra la tarjeta de acceso a la derecha (en móvil aparece el botón Acceder debajo). Corre al abrir /login; tocar o cualquier tecla la adelanta al instante. Con movimiento reducido abre ya asentada con BrandLogo quieto. Pantallas de carga completas solo usan AppTransition (con BrandLogo quieto): "Cargando espacio de trabajo…", la entrada (/auth/redirect, "Preparando tu espacio…") y "Cerrando sesión…". Cambiar de espacio no tiene capa: el marco se queda, la barra lateral funde sus rutas nuevas (SidebarNav con key del espacio y step-enter) y la página cambia con el fundido normal. Los colores del logo (--brand-logo-navy, --brand-logo-cyan, --brand-logo-red; en oscuro el navy pasa a #A9C1EE) solo viven en el logo, nunca en el chrome.

Fondo: superficie sólida neutra (`--background`) tanto en `WorkspaceBackdrop` (login, carga, selección, mantenimiento, errores, guía) como en `.workspace-stage` / `.workspace-main`. Sin cuadrícula de puntos, patrones ni fondos de color o animados.

Sidebar: 44px mínimo de hit area; ruta activa en selección elevada (.ui-seleccion: relleno de tarjeta, hairline, sombra de tarjeta y canto inferior; texto en text-primary-text), sin raya de color. Sin divisores. Orden fijo definido en lib/navigation.ts: rutas sueltas arriba (Inicio, Kanban) y después grupos colapsables (Desempeño, Capacitación, Motivacional) con título en texto chico atenuado sin mayúsculas (body-sm, como KICKER) y chevron, con el mismo hover de fila; cerrado, el grupo de la página actual pone su título en text-primary-text para que se sepa dónde estás. Todo renglón de la barra (rutas, Novedades, Avisos, Ajustes, Tema, Cerrar sesión) sale de sidebarRowClass + SidebarRowContent (components/sidebar-row.tsx), y el menú de celular y la barra de escritorio comparten el mismo cuerpo (SidebarCuerpo); y rutas en orden alfabético dentro de cada grupo; cada grupo recuerda si quedó abierto o cerrado, el de la ruta activa se abre al entrar y un grupo sin rutas visibles para el rol no se muestra. En desktop, viewport-bound con scroll en el main; se oculta por completo con un botón de ícono en el header, antes del título, y la preferencia persiste entre rutas; las vistas sin header en escritorio (evaluador) siempre la muestran. Arriba muestra el ícono del sistema y el espacio de trabajo actual (Capacitación, Seguridad e Higiene o, para el evaluador, Desempeño); los nombres largos pasan a dos renglones, no se recortan. El drawer móvil conserva su marca y permanece expandido. Usa rounded-md (8px) en links y controles; no uses rounded-full.

Navegación interna (components/ui/section-nav-layout.tsx, SECTION_NAV_*): misma densidad que el sidebar, filas de 44px en móvil y 32px desde md, texto body-md, ícono de 16px y apartado activo con la misma .ui-seleccion y font-medium; el indicador se desliza con el resorte espacial. La comparten Plantilla y las demás páginas con apartados, Configuración, Novedades e Ideas.

Header: altura de 48px; comparte grid y gutters con el main; título a la izquierda, cuenta a la derecha. Controles con 44px mínimo.

Notices flotantes: bottom-right en desktop, top-center en móvil, respetando safe areas.

3.7 Breakpoints
Nombre	Ancho	Cambios
Mobile	≤ 640px	Stacks 1 col; nav → menú (drawer); acciones principales a ancho completo
Tablet	768px	Grids 2-up; nav condensada
Laptop	1024px	Grids 3–4-up; nav completa
Desktop	1200px+	Contenedor centrado max-width, grids completos
4. Componentes — API canónica
Al crear o modificar componentes, usa estos nombres y variantes. No inventes variantes nuevas sin justificarlas.

Botones (components/ui/button.tsx; todas las variantes con rounded-md y cambio de forma al presionar)
variant	Apariencia	Cuándo
default	Fondo --primary (navy), texto de alto contraste, canto de tecla	Acción principal de la vista
secondary	Contenedor tonal: bg-primary-container, text-primary-text	Acción que sigue a la principal
outline	Fondo card, hairline	Acciones neutras
ghost	Transparente hasta hover; con tamaño de ícono va en gris (muted-foreground) por defecto	Barras, acciones inline y botones de ícono
destructive	Fondo --destructive	Borrar, cancelar algo que no se recupera
link	Texto primary-text subrayado al hover	Enlaces con forma de botón
Regla dura: una sola forma de botón (8px, 4px al presionar). Sin pills.
Borrar o quitar: prop destructive (texto rojo; con solo ícono, gris que se vuelve rojo al pasar el mouse), nunca text-destructive ni hover:text-destructive a mano. Solo ícono: size="icon" o "icon-sm", nunca size="sm" con w-(--control-height-sm) px-0. No repitas touch-target: los tamaños xs, sm, icon e icon-sm ya lo traen.

Inputs
Field (components/ui/field.tsx): todo campo con etiqueta va dentro de Field: label, required (asterisco rojo y "(obligatorio)" para lectores de pantalla), hint (ayuda gris), error (rojo chico con role="alert") y aside (dato a la derecha de la etiqueta, p. ej. el contador). Pone 8px entre etiqueta y control y le pasa al control su id, aria-invalid y aria-describedby. Si el control real va adentro (Select, un picker), pasa id con el suyo. Nunca armes Label + control + <p> de ayuda o error a mano, ni constantes locales de envoltorio (FIELD, CAMPO); la etiqueta no se re-estiliza (solo disposición en labelClassName, p. ej. lg:sr-only). Errores en línea de guardado o carga que no pertenecen a un campo usan `InlineError` (components/ui/alert.tsx: tamaño único body-sm, BadgeAlert y role="alert"), nunca `<p role="alert" className="text-body-* text-destructive">` a mano.
TextInput: fondo bg-card, texto foreground, 1px solid border-input (3:1, WCAG 1.4.11; hover a muted-foreground), rounded-md (8px), padding 8px 12px, body-md. Input, Textarea, SelectTrigger, MultiSelect y WeekStripCalendar comparten este mismo borde de campo (border-input); tarjetas, badges y botones conservan el hairline. Altura de campos y botones: la da --control-height desde la raíz (globals.css): 44px al tacto (celular y tablet) y 36px con mouse desde md (34px en densidad compacta), igual que los controles de barra. No pongas md:h-(--control-height-sm) ni alturas a mano en las vistas.

Focus: outline: 2px solid var(--ring) (cian de la marca); outline-offset: -1px; — una sola línea nítida montada sobre el borde del elemento (reemplaza al borde, no suma otra línea afuera); nunca 1.5px (se difumina entre píxeles) ni box-shadow de glow. Enlaces dentro de texto usan offset 2px. Es una sola regla en app/globals.css; los componentes no declaran su foco, solo usan .focus-inset cuando su contenedor recorta el contorno.

Controles compactos de toolbar
Botones de barras superiores, acciones inline, SelectTrigger size="sm", tokens de filtro y controles flotantes usan altura --control-height-sm (36px visual, 34px en modo compacto) con relative touch-target para mantener hit area de 44×44px. Los botones solo-icono de toolbar usan size="sm" y w-(--control-height-sm) px-0. Todo ajuste transversal de altura, borde, popover o scroll va directo en la primitiva de components/ui/*, nunca en parches locales.

Filtros unificados (components/ui/filter-token-bar.tsx)
Usa FilterBar en ambos workspaces. Contextos obligatorios (Mes, Año, Departamento, Periodo) van como tokens locked con hideAdd si no hay filtros opcionales; filtros opcionales usan + Filtrar, operadores (es, no es, es cualquiera de) y Limpiar solo cuando hay filtros activos. La busqueda global va en HeaderSearch.

Tabs unificados (components/ui/tabs.tsx)
Un solo patron de tabs en todo el sistema: linea inferior --primary de 2px, texto label-sm e icono opcional size-4. No construyas barras segmentadas con fondo o borde para cambiar de vista; ChoiceToggle se reserva exclusivamente para opciones dentro de formularios.

Popovers, tablas y paneles de detalle
Superficies flotantes (Popover, menús, toasts, barras flotantes): ui-floating-surface (hairline + --floating-shadow + radius 12px concéntrico con ítems de 8px + p-1; Tooltip usa rounded-md de 8px), sideOffset={6}, overflow-hidden y transicion de 130ms. Todo popover custom con role="dialog" debe llevar data-side="bottom" o "top".
Tablas (components/ui/table.tsx): el wrapper usa overflow-x-auto overflow-y-hidden para que touch-target::after no genere scroll vertical fantasma.
DataTable (components/ui/data-table.tsx, TanStack Table v9): useDataTableVisibility + useDataTable + DataTable + DataTableColumnsMenu. Menú "Columnas" en la barra para ocultar columnas, recordado por tabla; dos tablas con las mismas columnas comparten una visibilidad. loadingRows para el estado de carga. La vista sigue filtrando y paginando. Encabezado igual al resto (eyebrow sobre bg-muted/50); celda de acciones con py-0. En uso en Plantilla y Categorías.
TapMenu (components/ui/tap-menu.tsx, sobre DropdownMenu de Radix): acciones rápidas, solo escritorio. Botón transparente como la lupa del header, con un + que gira a × y abre de 3 a 6 filas-tarjeta (ícono, nombre, description y shortcut opcionales) debajo, alineadas a la derecha, con la pantalla desenfocada salvo un hueco sobre el botón. Filas entran una tras otra (un cuarto de --motion-menu-duration) con el resorte rápido y salen juntas en 150 ms; sin movimiento con reduced motion. Montado en el header por QuickActions (components/quick-actions.tsx): cada workspace define sus acciones y cada una abre su modal en la página actual; la primera vez lo explica un TourPopover. Actas, incumplimientos, retardos y omisiones se capturan solo desde su asistente (Incidencias): sus páginas de Registros ya no tienen botón de crear. Para listas largas, casillas o submenús, DropdownMenu.
Spinner (components/ui/spinner.tsx): único indicador de carga. Cuadrícula 3×3 que se llena y vacía en orden de dither, en currentColor; es un SVG y toma el tamaño de ícono (size-4 por defecto, el de los íconos dentro de Button). Sin label es decorativo; con label se anuncia. Button loading ya lo usa. No usar Loader2/LoaderCircle con animate-spin. Excepciones: recargar (RefreshCw), SaveStatus y NoticeIcon.
Barras internas (SectionNavLayout, ModalNavLayout, Novedades): apartados siempre en orden alfabético A-Z; lo ordena el componente, no el arreglo.
Ajustes es un modal (ResponsiveShell 2xl + ModalNavLayout, components/content/settings/settings-dialog.tsx), no una página: lo abre abrirAjustes() de lib/ajustes.ts; /ajustes redirige al inicio con el modal abierto. Dentro, los grupos no llevan tarjeta y las ayudas son de una frase corta o ninguna.
Tablas paginadas: las filas por página las da useFilasQueCaben(PAGE_SIZE) (lib/hooks), con su ref en la Card de la tabla (DataTable: prop tablaRef): caben las que permite el alto de main en escritorio (mínimo 5); PAGE_SIZE queda como respaldo en el teléfono. Excepción: listas que reparten una paginación entre varias tablas (Cumpleaños, Categorías) usan PAGE_SIZE fijo.
Combobox (components/ui/combobox.tsx): un valor de una lista larga o buscada (cursos, empleados). Mismo botón que Select; abre buscador + lista con flechas y Enter. Filtro local sin acentos por defecto (máx. 50 visibles) o búsqueda en servidor con onQueryChange/loading/error. No vuelvas a armar Popover + Input + lista a mano.

Selects con opciones de la base: SelectTrigger y MultiSelect aceptan loading (Spinner en lugar de la flecha y no abre, así no se elige ni se borra nada antes de que lleguen las opciones). Úsalo mientras llega el catálogo.
Capas y tiempos con variables (globals.css), nunca valores sueltos: z-index z-50 para menús/popovers/tooltips, z-(--z-flotante) 40 para elementos fijos bajo los menús, z-(--z-aviso) 60, z-(--z-capa) 100, z-(--z-transicion) 200, z-(--z-mantenimiento) 300; apertura de menús duration-(--motion-menu-duration); cambios de estado duration-(--motion-fast-duration) (150ms); aperturas de superficies duration-(--motion-base-duration) (200ms); layout duration-(--motion-layout-duration). Medidas con la escala de Tailwind (rem), no `-[Npx]`. Colores que no aceptan variables (meta theme-color, manifest, global-error) se actualizan a mano junto con --background. Las animaciones de framer-motion no leen variables CSS: toman duraciones, curvas y resortes de lib/motion.ts (MOTION y SPRINGS, espejo de --motion-*), nunca números sueltos.
Ícono de éxito o correcto: siempre BadgeCheck (lucide-react), en insignias success (Badge ya lo trae), estados cumplidos, confirmaciones (Guardado, Copiado) y acciones de cerrar o aprobar. No usar CircleCheck ni CheckCircle2. El ✓ simple (Check) queda solo para marcar selección (casillas, opción elegida, menús). Error, advertencia o no cumplido: siempre BadgeAlert (el color distingue error de advertencia); no usar CircleAlert, AlertCircle, CircleX, OctagonX, OctagonAlert ni TriangleAlert.
Fotos en Storage (egress de Supabase): toda foto se sube comprimida con prepararFoto/comprimirImagen (lib/imagen/comprimir.ts, 1600px JPEG 0.8) y con su miniatura en rutaMiniatura(ruta) (480px); cuadrículas y tiras muestran la miniatura (con la foto completa de respaldo para fotos anteriores) y solo la vista ampliada baja la completa. Los enlaces se firman con firmarRutas (lib/storage/firmas.ts), que reutiliza firmas vigentes (6 h) para que el navegador use su caché; nunca createSignedUrls directo. Subir con cacheControl largo: los nombres son uuid y no cambian.
nombrePropio (lib/texto/nombre-propio.ts): nombres, puestos, departamentos, áreas y cursos se guardan en MAYÚSCULAS y en pantalla se muestran con mayúscula por palabra ("Auxiliar del SGI B"): uniones en minúscula, siglas (SGI, EHS, RPS…), niveles (A, B, C) y códigos con dígitos (GP12, RG-REC-048) tal cual. Solo al mostrar: filtros, comparaciones, value de selects y lo que se guarda usan el valor original. EmployeeCell ya lo aplica. PDF, Excel, impresiones y mensajes (WhatsApp, correo) se quedan en MAYÚSCULAS por los formatos oficiales. No aplica a textos que escribe la gente (Kanban, ideas) ni a Plan anual y DNC, que se quedan en MAYÚSCULAS como sus formatos.
Catálogos de la organización: departamentos, áreas, puestos (con su tipo de evaluación), jefes y grupos de evaluadores viven en la base, nunca en el código. Se leen con useCatalogoOrganizacional() (pantallas) o cargarCatalogoOrganizacional() (funciones fuera de una pantalla), de lib/catalogos/organizacion-base.ts; se mantienen en /catalogos (solo dev, Ajustes › Avanzado) y los puestos en Plantilla › Puestos. Al escribir en ellos llama a invalidarCatalogoOrganizacional(). Compara departamentos sin acentos (departamentoEn, normalizeDepartamento) y puestos con clavePuesto. En el código solo quedan TURNOS, ESCOLARIDAD, lo de cursos y las áreas del recorrido en el teléfono (FINDING_DEPARTMENTS, porque la captura funciona sin conexión).
Paneles de detalle flotantes (components/ui/floating-detail-panel.tsx): barra flotante ui-floating-surface con botones size="sm", divisor hairline de 1px entre paginacion y cierre, teclado ArrowLeft/ArrowRight en document y layout de 2 columnas con foto full-bleed (border-l) y datos con ownScroll.

Importacion JSON y Novedades
Cargas masivas JSON: flujo compartido de 2 pasos (components/content/plantilla/json-import-step.tsx) dentro del menu lateral (SECTION_NAV_*): Paso 1 pegar + Validar (textarea fija sin scroll en placeholder), Paso 2 resumen + Editar JSON / Cargar.
Novedades (lib/changelog.ts): español cotidiano sin jerga tecnica, titulos de una linea (<= 35 caracteres) y viñetas cortas que quepan en sm:h-[19rem] sin scroll vertical.

Cards
Firmas Planta (identidad, en primitivas):
- Cajetín (components/ui/cajetin.tsx): recuadro de datos de plano arriba de la ficha de un registro; celdas RecordField de dos en dos, rótulo eyebrow y solo líneas interiores de 1px (sin borde ni radio propios: el contenedor ya los pone). Solo los 4 datos clave; el resto sigue en la lista de la ficha.
- Frente de material (.frente-material, --frente-material-ancho): borde cian (--ring) del frente que avanza en Progress. Es el único uso del cian fuera del foco; las barras de avance usan Progress, no divs propios.
- Marcas de registro (.marcas-registro): esquinas en L del EmptyState md en lugar del borde punteado.

Card (components/ui/card.tsx): bg-card, hairline, rounded-xl (12px) y --card-shadow (casi plana: filo de luz arriba y 1px de contacto); solo al pasar el mouse sube a --floating-shadow-hover si es interactiva. Toda superficie de contenido la usa (paneles, tarjetas de Kanban, contenedores de tablas, calendarios); con asChild viste article/section/ol sin div extra. No armes divs "rounded-xl border bg-card" a mano. Dentro de una Card, las agrupaciones internas (tablas, acordeones, recuadros) solo llevan hairline: nunca una sombra dentro de otra.

5. Reglas de oro (Do / Don't)
✅ Haz
Superficies neutras de la paleta activa (background, card, popover); el texto sale de foreground y muted-foreground.

Color con función: primario para acciones, selección elevada (.ui-seleccion) para lo seleccionado, semánticos para estados.

Una sola forma de botón: rounded-md (8px) que se cierra a 4px al presionar.

Controles y barras planos; contenido en Card (hairline + --card-shadow). --floating-shadow es solo para lo que flota: menús, popovers, modales.

Cifras tabulares en toda la app desde body (font-variant-numeric: tabular-nums): no agregues la clase tabular-nums.

Tablas densas con mouse: desde md, filas de 36px (--table-head-height 2.25rem, --table-cell-padding-y 0.4375rem); en el teléfono 48 / 42px.

Headings en IBM Plex Sans 600 con tracking negativo leve desde 24px.

Usa tokens CSS variables (var(--primary), var(--primary-container), etc.); nunca hardcodees hex en el JSX/servidor.

Movimiento de posición o forma con los resortes de M3 (SPRINGS en lib/motion.ts, --motion-ease-spring* en CSS).

❌ No hagas
No rellenes superficies grandes con color: usa solo las superficies de la paleta activa y reserva el primario para acciones y estados seleccionados.

No uses pills ni rounded-full en botones, badges o navegación.

No apiles sombras. Hairline + (como máximo) una sombra fina en capas.

No uses negro ni blanco puros: usa el foreground y las superficies de la paleta activa.

No añadas un segundo sistema decorativo. Excepción aprobada: login y selección de workspace comparten Ink Ridges con los colores neutros del tema; no lo extiendas al chrome ni a otras rutas. Los colores del logo solo viven en la bienvenida de marca.

No agregues tracking negativo a textos menores de 24px.

No declares ni cargues familias tipográficas distintas de IBM Plex Sans y Source Sans 3 (opción de Ajustes) en la interfaz; los formatos imprimibles y PDF usan Inter.

No introduzcas pesos tipográficos nuevos (light/black/italic).

No cargues las fuentes con <link> ni desde una API en tiempo de ejecución; usa solo lib/fonts.ts (next/font).

No uses --primary para texto largo ni para fills decorativos. Solo acciones primarias y estados seleccionados.

6. Accesibilidad
Hit area mínimo 44×44px al tacto en todo control interactivo (botones, nav, icon buttons); con mouse (pointer: fine) los controles miden 36px, por encima del mínimo de 24px de WCAG 2.5.8. Se consigue vía line-height + min-height (o touch-target en controles compactos), nunca con padding vertical que rompa la regla de "padding solo horizontal".

Focus visible siempre: outline: 2px solid var(--ring); outline-offset: -1px; definido una sola vez en app/globals.css. No elimines el outline ni agregues clases de foco por componente.

Contraste: usa los tokens foreground/muted-foreground del tema activo y verifica AA en cada superficie. muted-foreground se reserva para texto secundario.

Iconos decorativos: aria-hidden="true". Iconos con función: aria-label obligatorio.

Botones de solo icono: aria-label no negociable.

7. Convenciones de código
Estructura
text
/app                      → rutas Next.js (App Router)
  /(workspace), /workspace → workspace autenticado
  /login, /offline, /guia-evaluador, /api
  globals.css             → CSS variables + base
/components
  /ui                     → primitivas (Button, Input, Card, …)
  /content                → vistas por módulo
/lib
  motion.ts               → duraciones y resortes para framer-motion
Reglas de estilo
No hardcodees hex en componentes. Usa siempre var(--token) o la clase Tailwind mapeada (ej. bg-card, text-primary-text, bg-primary-container, border-border).

No crees clases utilitarias ad-hoc para colores; si falta un token, agrégalo en globals.css y en tailwind.config.ts, no lo inventes inline.

Componentes presentacionales no deben importar lógica de negocio; los datos llegan por props.

Server Components por defecto; "use client" solo cuando haya estado, efectos o handlers.

Tipado estricto: no any implícito. Si el tipo es desconocido, usa unknown y refina.

No introduzcas librerías de UI completas (MUI, Chakra, Ant, etc.) — romperían el sistema.

Naming
Componentes: PascalCase. Archivos de componente: PascalCase.tsx. Utilidades: kebab-case.ts.

Props: camelCase. Booleanos con prefijo is/has/should.

Variantes de componentes: prop variant con union literal ("primary" | "ghost" | …).

8. Antes de dar una tarea por terminada
Checklist rápida — el agente debe verificarla:

□ ¿Las superficies usan los tokens del tema activo (background, card, popover)?
□ ¿Los textos usan foreground o muted-foreground, y el texto sobre contenedor tonal usa text-primary-text?
□ ¿Los botones usan la primitiva Button (rounded-md, sin pill)?
□ ¿Las superficies de contenido usan la primitiva Card (hairline + --card-shadow) y no divs armados a mano?
□ ¿Los headings usan IBM Plex Sans 600 y los tokens de la escala (sin tamaños escritos a mano)?
□ ¿Los textos, etiquetas y código usan IBM Plex Sans (o Source Sans 3 si se eligió)?
□ ¿El workspace usa solo la paleta activa?
□ ¿Los controles interactivos tienen ≥44px de hit area?
□ ¿El focus es visible y sale de la regla única de globals.css (--ring, sin clases propias)?
□ ¿Los colores salen de var(--token), no de hex hardcodeado?
□ ¿Sin `title` nativo para tooltips? Usa `Pista` (components/ui/tooltip.tsx); `title` solo en iframe.
□ ¿En las barras los filtros van a la izquierda y las acciones a la derecha, con la principal al final? (Excepción: franjas de paneles de /inicio.)
□ ¿Los controles de toolbar usan size="sm" (--control-height-sm), los inputs usan border-border bg-card, los filtros usan FilterBar y los tabs usan Tabs de linea inferior?
□ ¿Compila (npm run build) y pasa impeccable detect --json sin hallazgos? (Excepción aprobada: bounce-easing sobre --motion-ease-spring.)
9. Cuándo preguntar en vez de asumir
Detente y pregunta al humano si:

El cambio requiere una nueva variante de componente no listada en la sección 4.

El cambio requiere un color, peso tipográfico o radio nuevo no documentado.

El cambio pide una sombra más fuerte que "floating".

El cambio sugiere un segundo sistema decorativo (ilustraciones raster, glows, blur decorativo).

El cambio va a introducir una dependencia de UI (MUI, Chakra, Ant, etc.).

El cambio contradice alguna regla de la sección 5.

En caso de duda: menos es más. Planta es un ejercicio de resta. El agente debe restar antes que añadir.

<!-- antislop:start -->
## antislop
For UI, copy, people, mobile layout, or code comments work, read these installed skill files directly (use these paths even if a same-named global skill exists):
- Core filter, always on: `antislop`: `.agents/skills/antislop/SKILL.md`
- People: `antislop-human`: `.agents/skills/antislop-human/SKILL.md`
- Mobile / responsive: `antislop-layoutmobile`: `.agents/skills/antislop-layoutmobile/SKILL.md`
- Code comments: `antislop-code`: `.agents/skills/antislop-code/SKILL.md`
- Copy & text: `antislop-copywriting`: `.agents/skills/antislop-copywriting/SKILL.md`
- UI / visual: `antislop-ui`: `.agents/skills/antislop-ui/SKILL.md`
Before starting, follow the core's "Two Usage Modes" section in strict order: explicit session instruction first, then global preference, then ask. A session instruction always wins. For a resolved mode, say `antislop active: <mode> (session override).` or `antislop active: <mode> (global preference).` once before presenting findings or making edits, using the actual mode and source. Acknowledging the user's request without naming the source does not replace this notice.
Only an explicit choice of antislop during or after selects a session mode. A request to review, audit, or avoid file edits does not select a mode; read the global preference in that case. Another skill's mode does not select antislop's mode.
If the mode is unresolved, ask during/after and end the response; wait for the answer before any UI review, planning, or concept. For read-only tasks, put the active-mode notice only at the start of the final answer, never in progress messages. For editing tasks, announce before the first edit and omit it from the final answer.
To update antislop later: `npx antislop-ai --update`, or run `npx antislop-ai` and pick Overwrite them.
<!-- antislop:end -->
