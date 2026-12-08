# Tecnología Multimedia

Repositorio de la práctica de la asignatura **Tecnología Multimedia**, del Grado en **Ingeniería Informática**. La asignatura se cursó como optativa durante 4º (2025-26).

El objetivo de la asignatura no era tanto "hacer una web" como construir una **web-app de una sola página** que destacara en los cuatro criterios de **Google Lighthouse**: *Performance*, *Accessibility*, *Best Practices* y *SEO*. Es decir, una web pensada para cargar rápido, funcionar bien en móvil, ser accesible y estar correctamente indexada.

El resultado es **Rutas de Mallorca**, una guía interactiva de senderismo por la isla de Mallorca que reúne catálogo de rutas, mapa, meteorología, un quiz y área de usuario.

> Versión desplegada del proyecto: <https://www.rutasmallorca.online>

## Requisitos de la práctica y cómo se implementan

| Requisito | Implementación |
|---|---|
| Web responsive y *mobile-first* | Bootstrap 5, *media queries* propias y componentes adaptados a pantalla pequeña |
| Buenas puntuaciones en Lighthouse | Precarga de CSS, `preconnect`, `loading="lazy"`, imágenes WebP con *fallback* JPG, caché en `localStorage` y carga diferida de Leaflet |
| Accesibilidad | Enlace "saltar al contenido", landmarks, roles y `aria-*`, trampa de foco en modales, navegación por teclado y regiones `aria-live` |
| SEO | HTML semántico, `meta description`, `lang`, jerarquía de encabezados y datos estructurados JSON-LD de schema.org |
| Datos dinámicos en JSON con schema.org | Rutas (`ItemList` / `TouristTrip`) y quiz (`Quiz` / `Question`) |
| Uso de APIs | Leaflet + OpenStreetMap, Open-Meteo, Web Speech API, Firebase y Web3Forms |
| JSON de otro equipo | Rutas del equipo de *Rutas de Pedra en Sec*, integradas desde una copia local del JSON del equipo externo |

## Funcionalidades

- **Catálogo de rutas**: 19 rutas propias más 11 puntos de interés de la Ruta de Pedra en Sec (GR-221). Cada ruta incluye dificultad, distancia, duración, tipo de recorrido, desnivel y descripción.
- **Filtros y paginación**: por dificultad, kilómetros máximos, duración máxima, tipo (circular/lineal), favoritos y rutas de Pedra en Sec.
- **Ficha de ruta**: galería de imágenes y vídeos, miniatura de vídeos de YouTube, mapa Leaflet con el trazado, meteorología actual y lectura de la descripción mediante voz sintética o narración grabada.
- **Favoritos**: se guardan en el navegador y, si el usuario inicia sesión, se sincronizan con Firestore.
- **Quiz**: 30 preguntas sobre Mallorca; en cada partida se escogen 10 al azar y se barajan las opciones. El historial de resultados se conserva por usuario.
- **Login externo de usuario**: inicio de sesión con Google (Firebase Authentication) y sincronización de favoritos e historial del quiz en Firestore.
- **Internacionalización**: español, inglés y chino, con selector en la cabecera y persistencia del idioma elegido.
- **Formulario de contacto**: envío mediante la API de Web3Forms, con validación y mensajes accesibles.

## Estructura del repositorio

```text
.
├── index.html                  # Única página de la aplicación
├── .htaccess                   # Cabeceras de caché para servidores Apache
├── README.md
└── assets/
    ├── css/
    │   ├── main.css            # Estilos propios (base de la plantilla + cambios)
    │   ├── main.min.css
    │   ├── i18n-switcher.css
    │   └── i18n-switcher.min.css
    ├── js/
    │   ├── i18n.js             # Motor de traducciones
    │   ├── gestorUsuarios.js   # Firebase Auth + Firestore (módulo ES6)
    │   ├── gestorRutas.js      # Carga, filtrado, tarjetas, modal y galería
    │   ├── gestorQuiz.js       # Lógica y modales del quiz
    │   ├── mapaHero.js         # Mapa Leaflet de la portada
    │   ├── gestionContacto.js  # Envío del formulario de contacto
    │   └── main.js             # Comportamiento general de la plantilla
    ├── json/
    │   ├── rutas.json          # Rutas propias (schema.org)
    │   ├── preguntasQuiz.json  # Preguntas del quiz (schema.org)
    │   ├── rutasotrogrupo.json # JSON del equipo de Pedra en Sec
    │   └── i18n/               # es.json, en.json, zh.json
    ├── img/                    # Logotipos, avatares, imágenes de rutas y thumbs/
    ├── audio/                  # Narraciones de las rutas
    ├── video/                  # Vídeos y miniaturas
    ├── scss/                   # Reservado por la plantilla (sin fuentes Sass)
    └── vendor/                 # Bootstrap, Bootstrap Icons y librerías de la plantilla
```

Los archivos `*.min.js` y `*.min.css` son las versiones minificadas que carga `index.html`; los archivos sin `.min` son el código fuente correspondiente.

## Datos: JSON con schema.org

### `assets/json/rutas.json`

Objeto `ItemList` cuyos elementos son `TouristTrip`. De cada ruta se aprovechan:

- `name` y `description`;
- `image` (`ImageObject`), para la galería;
- `itinerary.geo.line` (`GeoShape`), con la secuencia de coordenadas del trazado;
- `additionalProperty` (`PropertyValue`), de donde se extraen distancia, duración,
  dificultad, tipo de recorrido y desnivel;
- `subjectOf` (`VideoObject` / `AudioObject`), para vídeos y narraciones.

### `assets/json/preguntasQuiz.json`

Objeto `Quiz` con un array `hasPart` de `Question`. Cada pregunta incluye la respuesta correcta (`acceptedAnswer`) y las opciones (`suggestedAnswer`).

### `assets/json/rutasotrogrupo.json`

JSON desarrollado por el equipo de la Ruta de Pedra en Sec. Como hicieron la mayoría de grupos, se integró una **copia local** del archivo debido a las dificultades de que el acceso directo al JSON remoto quedaba bloqueado por CORS. De este archivo se consume la ruta `ruta-pedra-sec-mallorca` y sus `pois` (puntos de interés, narración e imagen).

### `assets/json/i18n/*.json`

Diccionarios de traducción con claves anidadas. `i18n.js` los carga según el idioma activo y aplica los textos a los elementos con `data-i18n` y `data-i18n-attr`.

## APIs y servicios externos

| Servicio | Uso |
|---|---|
| OpenStreetMap + Leaflet | Mapa de la portada y trazado de cada ruta |
| Open-Meteo | Meteorología actual en el punto de inicio de la ruta |
| Web Speech API | Lectura de la descripción de la ruta con voz sintética |
| Firebase Authentication | Inicio de sesión con Google |
| Firebase Firestore | Sincronización de favoritos e historial del quiz |
| Web3Forms | Envío del formulario de contacto |
| Google Fonts | Tipografías Roboto, Poppins y Raleway |

## Tecnologías

- HTML5, CSS3 y JavaScript (ES6+) sin framework de aplicación.
- Bootstrap 5.3 y Bootstrap Icons.
- Leaflet 1.9 (cargado bajo demanda desde CDN).
- Firebase 12 (Auth y Firestore).
- JSON basado en schema.org.
- Imágenes WebP con *fallback* a JPG y miniaturas para las tarjetas.

## Puesta en marcha

La aplicación hace `fetch` de los JSON y usa módulos ES6, por lo que **no funciona abriendo `index.html` con `file://`**. Basta con servir la carpeta por HTTP:

```bash
# Opción 1: Python
python -m http.server 8080

# Opción 2: Node
npx serve .
```

Después, abrir <http://localhost:8080>.

El archivo `.htaccess` incluido aplica cabeceras de caché de un año a los recursos estáticos; solo tiene efecto en servidores Apache. Las claves de Firebase y de Web3Forms están anonimizadas con placeholders; consulta [APIKEYS_README.md](APIKEYS_README.md) para saber exactamente qué archivos y líneas sustituir si reutilizas el proyecto.

## Créditos y notas

- Práctica realizada **en grupo**. La sección "Nosotros" de la web enlaza a los perfiles de GitHub de ambos autores.
- La maquetación parte de la plantilla **TravelTime** de [BootstrapMade](https://bootstrapmade.com/traveltime-bootstrap-travel-template/), de la que se reutilizaron `index.html` y la hoja de estilos base. El resto de páginas de la plantilla se descartó y el diseño, los estilos y toda la lógica se modificaron de forma sustancial para adaptarlos al proyecto.
- El profesorado de la asignatura **permitía y promovía/recomendaba** el uso de herramientas de IA como apoyo al desarrollo, por lo que se emplearon para facilitar algunas partes del trabajo.
- Parte de los datos de rutas procede de fuentes públicas y del JSON del equipo de la Ruta de Pedra en Sec. El material se utiliza con fines exclusivamente académicos y sin ánimo de lucro.
