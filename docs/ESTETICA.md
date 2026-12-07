# Estética: aspectos de entrenador

Propuesta del 2026-12-06, aprobada el mismo día y hecha (fases 1 a 5, salvo los aspectos de eventos). Nadie va a dibujar piezas propias: no habrá marcos ni fondos, solo aspectos y títulos.

Idea (a partir de lo que propuso un alumno): que cada jugador elija el aspecto de su entrenador, que los entrenadores, el rival, los líderes y el Equipo Ocaso también tengan cara, y que la estética sea una forma más de gastar dinero sin tocar el equilibrio del juego.

## De dónde salen los sprites

- **PokeAPI no tiene sprites de entrenadores** (solo pokemon y objetos).
- **Pokémon Showdown** tiene unos 1.500 en `https://play.pokemonshowdown.com/sprites/trainers/<nombre>.png` (564 sin contar variantes). Todos son de **80×80 y estilo Negro/Blanco**, también los de generaciones nuevas, así que pegan con los sprites animados de Negro/Blanco que ya usan los pokemon del juego.
- Los derechos son de Nintendo/Game Freak, igual que los de los pokemon que ya se usan. El juego no se monetiza ni se publicita.
- **No se cargan desde Showdown:** se descargan los elegidos y se sirven desde el propio juego (`apps/web/public/trainers/<clave>.png`), para no gastarles ancho de banda ni depender de sus rutas. Habrá una página de créditos (Showdown y Nintendo/Game Freak).
- Son personajes completos, no piezas: no hay complementos encajables (gorras, mochilas...). Lo "modular" se cubre con títulos, marcos y fondos de la tarjeta de entrenador (ver más abajo).

## Cómo funciona

**Aspectos.** Cada jugador tiene un aspecto puesto (`user.appearance`) y un armario con los que tiene (`user.wardrobe`). Cambiarse es gratis.

**Catálogo** (en el código, ampliable desde el panel): `{ clave, nombre, rareza, de dónde sale }`.

| Rareza | Precio orientativo | Ejemplos |
|---|---|---|
| Inicial | gratis | Protagonistas de cada generación |
| Común | 5.000 | Joven, Chica, Cazabichos, Pescador... |
| Rara | 25.000 | Entrenador Guay, Karateka, Científica... |
| Épica | 100.000 | Veterano, Ninja, Chica Kimono... |
| Premio | no se vende | Líderes al ganar su medalla, Campeona, Torre, Pokédex |

**De dónde salen:**
- **Tienda de estilo:** fija por rareza, más un aspecto destacado que rota (como los productos estrella).
- **Premios que no se compran:** el aspecto de cada líder al conseguir su medalla, el de la Campeona al ganar la Liga, uno por llegar lejos en la Torre y otro por completar la Pokédex. Son los que más se lucen.
- **Sobres y eventos:** aspectos que salen en sobres (los repetidos se cambian por dinero) y de temporada mientras dura un evento.
- **No se venden en el mercado entre jugadores** (volvería el problema de pasarse dinero entre cuentas y los premios perderían valor).

**Además:** **títulos** ("Aventurero", "Coleccionista", "Campeón de la Liga"...), que no necesitan dibujo; unos se compran y otros son logros.

**Dónde se ve:** cabecera y perfil, clasificación, Estadio (tu aspecto frente al del rival antes del PvP), intercambios, vendedor en el mercado. Y en los combates: el sprite del entrenador, del rival, del líder (junto a su frase) y del Equipo Ocaso.

## Cómo está hecho

- **Catálogo:** `apps/api/content/appearances.js` (aspectos con nombre en castellano y rareza, títulos, y el sprite de cada título de entrenador, líder, rival y miembro del Equipo Ocaso).
- **Imágenes:** `apps/web/public/trainers/<clave>.png`, descargadas con `npm run fetch-trainers` (en `apps/api`; solo baja las que falten). Un test comprueba que no falte ninguna.
- **Lógica:** `apps/api/src/style.js`. Los premios y los títulos de logros **no se guardan**: se calculan del progreso (medallas, Liga, Torre, Pokédex, Equipo Ocaso), así que quien ya los había conseguido los tiene. El premio de cada medalla es el aspecto de su líder (`gym.sprite`, que se elige en el panel; sin elegir, el de su nombre).
- **Rutas:** `GET /api/style` (armario), `POST /api/style/buy`, `PUT /api/style` (ponerse aspecto o título), `GET /api/style/players?u=...` (aspecto de otros jugadores).
- **Pantallas:** Armario (pestaña Pokémon del mapa, o tocando tu aspecto en la cabecera), aviso en el mapa si aún no has elegido aspecto. Se ve en la cabecera, la clasificación (con el título), el estadio y el PvP, los intercambios y el vendedor del mercado. En los combates, el sprite del rival junto a su nombre y en el bocadillo cuando habla.
- **Sobres:** `appearance.chance` % de traer un aspecto de la rareza del sobre (comunes en los comunes, comunes y raros en los raros, raros y épicos en los épicos); si ya lo tiene, la mitad de su precio. Por defecto: 5 % el de plata y 15 % el dorado (en los sobres ya creados hay que ponerlo en el panel o con `npm run seed -- --update-packs`).
- **Panel:** pestaña Estilo (precio por rareza, descuento del destacado, precio propio o quitar de la venta cada aspecto), aspecto del líder al editar un gimnasio y probabilidad de aspecto en cada sobre.
- **Reiniciar la partida** quita lo comprado (se pagó con el dinero de esa partida) y conserva un aspecto inicial puesto.

**Pendiente:** aspectos de temporada en los eventos, y los sprites en los avisos del mapa (rival, Equipo Ocaso).

## Entrada de los entrenadores y frases (hecho, 2026-12-06)

- En cualquier combate contra un entrenador (zonas, gimnasios, Liga, Torre, rival, Equipo Ocaso), antes de que salga su pokemon el entrenador entra en la arena con su frase. Al tocar el bocadillo, se aparta y saca a su pokemon. Al ganar o perder vuelve a salir con la frase que toca; en gimnasios, Liga y Torre, el siguiente entrenador entra igual.
- **Frases por tipo de entrenador:** `apps/api/content/trainerLines.js`, 20 tipos con 10 frases por lista (al empezar, si gana, si pierde). El tipo sale del título del nombre ("Pescador Tomás"). Se elige una al azar de cada lista al aparecer el entrenador y se guarda en el combate (`battle.lines`). `{jugador}` se cambia por el nombre del jugador. Lógica en `apps/api/src/trainerLines.js`.
- Los líderes (con su nueva frase "si gana", en el panel de gimnasios), el rival y el Equipo Ocaso usan sus frases propias; las que no tengan, las de su tipo.
- **Panel, pestaña Frases:** cambiar las frases, títulos y aspecto de cualquier tipo (los predefinidos se pueden devolver a sus frases de siempre), crear tipos nuevos vacíos o copiando otro como plantilla. Se guardan en `settings.trainerTypes`.
- **Nombres al azar:** cada título tiene su lista de nombres (10 por defecto, de chica en los títulos femeninos; editables en Mundo › Entrenadores). En una zona, el nombre del entrenador puede quedar vacío (sale uno de su título) o llevar varios separados por comas (sale uno de esos). Los entrenadores genéricos y los de la Torre también los usan (`trainerFullName` en `trainerLines.js`).
- En Mundo › Zonas el título de cada entrenador se elige de los tipos (con su sprite), y cada tipo dice qué entrenadores lo usan.
- El aspecto del jugador se quitó de la cabecera (salía aplastado): ahora está en la tarjeta de entrenador del mapa. El retoque general de la interfaz se hizo el 2026-12-07: barra de pestañas común en todas las pantallas (menos combates), cabecera con el color de cada sección y segmentos en Pokémon y Objetos (`apps/web/src/utils/screens.js`).
- Piezas comunes de la interfaz (2026-12-07), para no rehacerlas en cada pantalla:
  - Avisos flotantes y ventana de confirmar: `useToast` y `useConfirm` en `components/feedback/Feedback.jsx` (nada de `alert()` ni `confirm()`). Cargando y vacío: `Loading` y `EmptyState`.
  - Explicación de la pantalla: `<ScreenInfo>` (sale con el botón ⓘ de la cabecera). Título propio en la cabecera: `useScreenTitle` (`context/shellContext.js`).
  - Elegir pokemon: `PokemonPicker` / `PokemonPickerSheet` (`components/pokemon/PokemonPicker.jsx`), con equipo, PC, buscador y el motivo de los que no se pueden elegir.
  - Colores con nombre en `apps/web/src/index.css` (`--success-*`, `--warning-*`, `--danger-*`, `--info-*`, `--highlight-bg`, `--gold/silver/bronze`, `--hp-*`, `--status-*`): usarlos en vez de escribir el color. Los de tipo pokemon siguen aparte.
  - Los estilos de las pantallas de juego están en `views/game/styles/`, uno por pantalla; `Game.css` solo los importa.
  - Botones: todos tienen un canto inferior (sombra, `--edge`) y se hunden al pulsarlos. El principal (`btn-primary`) es rojo y el de acento (`btn-accent`) amarillo, con degradado y su canto más oscuro.
  - Fichas de acción (`.game-tile` + `.game-tile__icon` en `index.css`): degradado blanco, icono en un círculo de color y canto de ese color (`--tone` / `--tone-soft`; por defecto, el de la sección). Las usan el mapa (Entrenador, Gimnasio, Centro), los retos de Entrenador y el combate.
  - Combate: Luchar grande a la izquierda (rojo, con el mismo relieve) y el resto de acciones en fichas a la derecha. Los paneles (movimientos, objetos, equipo) llevan la misma cabecera, `BattlePanelHead`, con «Volver» arriba. El cuadro de mensajes es claro, como el bocadillo de los personajes.
  - Explorar, el resumen de fin de combate y el Centro Pokémon van dentro del marco (sección Aventura); el combate lo esconde solo mientras se lucha (`useImmersive(on)`).
  - Panel de administración: sección propia (índigo, sin pestaña en la barra), con la cabecera del juego. La flecha vuelve a la portada del panel (`useScreenBack`). Avisos y confirmaciones, los del juego.

## Fases

1. **Selección:** revisar la propuesta de abajo, descargar los elegidos al proyecto y crear el catálogo.
2. **Tu aspecto:** elegirlo entre los iniciales y verlo en la cabecera, el perfil, la clasificación, el PvP, los intercambios y el mercado.
3. **Armario y tienda de estilo**, títulos, y panel para gestionar el catálogo (rarezas, precios, qué está a la venta).
4. **Premios, sobres y eventos.**
5. **Entrenadores, rival, líderes y Ocaso con su sprite** en los combates; en el panel, al editar un gimnasio o un entrenador, se elige su sprite.

## Propuesta de selección (para revisar)

Las imágenes salen de Showdown solo para verlas aquí; en el juego irán descargadas.

### Iniciales (gratis): protagonistas

| | | | | | |
|---|---|---|---|---|---|
| ![](https://play.pokemonshowdown.com/sprites/trainers/red.png) red | ![](https://play.pokemonshowdown.com/sprites/trainers/green.png) green | ![](https://play.pokemonshowdown.com/sprites/trainers/ethan.png) ethan | ![](https://play.pokemonshowdown.com/sprites/trainers/lyra.png) lyra | ![](https://play.pokemonshowdown.com/sprites/trainers/brendan.png) brendan | ![](https://play.pokemonshowdown.com/sprites/trainers/may.png) may |
| ![](https://play.pokemonshowdown.com/sprites/trainers/lucas.png) lucas | ![](https://play.pokemonshowdown.com/sprites/trainers/dawn.png) dawn | ![](https://play.pokemonshowdown.com/sprites/trainers/hilbert.png) hilbert | ![](https://play.pokemonshowdown.com/sprites/trainers/hilda.png) hilda | ![](https://play.pokemonshowdown.com/sprites/trainers/nate.png) nate | ![](https://play.pokemonshowdown.com/sprites/trainers/rosa.png) rosa |

### Comunes (tienda)

| | | | | | |
|---|---|---|---|---|---|
| ![](https://play.pokemonshowdown.com/sprites/trainers/youngster.png) youngster | ![](https://play.pokemonshowdown.com/sprites/trainers/lass.png) lass | ![](https://play.pokemonshowdown.com/sprites/trainers/bugcatcher.png) bugcatcher | ![](https://play.pokemonshowdown.com/sprites/trainers/picnicker.png) picnicker | ![](https://play.pokemonshowdown.com/sprites/trainers/camper.png) camper | ![](https://play.pokemonshowdown.com/sprites/trainers/fisherman.png) fisherman |
| ![](https://play.pokemonshowdown.com/sprites/trainers/swimmer.png) swimmer | ![](https://play.pokemonshowdown.com/sprites/trainers/swimmerf.png) swimmerf | ![](https://play.pokemonshowdown.com/sprites/trainers/hiker.png) hiker | ![](https://play.pokemonshowdown.com/sprites/trainers/backpackerf.png) backpackerf | ![](https://play.pokemonshowdown.com/sprites/trainers/schoolkid.png) schoolkid | ![](https://play.pokemonshowdown.com/sprites/trainers/schoolkidf.png) schoolkidf |
| ![](https://play.pokemonshowdown.com/sprites/trainers/pokefan.png) pokefan | ![](https://play.pokemonshowdown.com/sprites/trainers/pokefanf.png) pokefanf | ![](https://play.pokemonshowdown.com/sprites/trainers/cyclist.png) cyclist | ![](https://play.pokemonshowdown.com/sprites/trainers/cyclistf.png) cyclistf | ![](https://play.pokemonshowdown.com/sprites/trainers/sailor.png) sailor | ![](https://play.pokemonshowdown.com/sprites/trainers/cowgirl.png) cowgirl |

### Raros (tienda)

| | | | | | |
|---|---|---|---|---|---|
| ![](https://play.pokemonshowdown.com/sprites/trainers/acetrainer.png) acetrainer | ![](https://play.pokemonshowdown.com/sprites/trainers/acetrainerf.png) acetrainerf | ![](https://play.pokemonshowdown.com/sprites/trainers/blackbelt.png) blackbelt | ![](https://play.pokemonshowdown.com/sprites/trainers/battlegirl.png) battlegirl | ![](https://play.pokemonshowdown.com/sprites/trainers/scientist.png) scientist | ![](https://play.pokemonshowdown.com/sprites/trainers/scientistf.png) scientistf |
| ![](https://play.pokemonshowdown.com/sprites/trainers/pokemonranger.png) pokemonranger | ![](https://play.pokemonshowdown.com/sprites/trainers/pokemonrangerf.png) pokemonrangerf | ![](https://play.pokemonshowdown.com/sprites/trainers/pokemonbreeder.png) pokemonbreeder | ![](https://play.pokemonshowdown.com/sprites/trainers/pokemonbreederf.png) pokemonbreederf | ![](https://play.pokemonshowdown.com/sprites/trainers/gentleman.png) gentleman | ![](https://play.pokemonshowdown.com/sprites/trainers/lady.png) lady |
| ![](https://play.pokemonshowdown.com/sprites/trainers/beauty.png) beauty | ![](https://play.pokemonshowdown.com/sprites/trainers/artist.png) artist | ![](https://play.pokemonshowdown.com/sprites/trainers/guitarist.png) guitarist | ![](https://play.pokemonshowdown.com/sprites/trainers/punkguy.png) punkguy | ![](https://play.pokemonshowdown.com/sprites/trainers/punkgirl.png) punkgirl | ![](https://play.pokemonshowdown.com/sprites/trainers/idol.png) idol |

### Épicos (tienda)

| | | | | | |
|---|---|---|---|---|---|
| ![](https://play.pokemonshowdown.com/sprites/trainers/veteran.png) veteran | ![](https://play.pokemonshowdown.com/sprites/trainers/veteranf.png) veteranf | ![](https://play.pokemonshowdown.com/sprites/trainers/ninjaboy.png) ninjaboy | ![](https://play.pokemonshowdown.com/sprites/trainers/kimonogirl.png) kimonogirl | ![](https://play.pokemonshowdown.com/sprites/trainers/richboy.png) richboy | ![](https://play.pokemonshowdown.com/sprites/trainers/madame.png) madame |

### Personajes del juego (y premios)

Los líderes del juego son propios, así que la propuesta busca líderes oficiales del mismo tipo y con un aspecto que encaje con el nombre. Cada uno sería también el **premio** al ganar su medalla.

| Personaje | Sprite propuesto | |
|---|---|---|
| Trigo (Gimnasio Pradera, normal) | cheren | ![](https://play.pokemonshowdown.com/sprites/trainers/cheren.png) |
| Hiedra (Gimnasio Enramada, bicho) | viola | ![](https://play.pokemonshowdown.com/sprites/trainers/viola.png) |
| Marea (Gimnasio Marejada, agua) | nessa | ![](https://play.pokemonshowdown.com/sprites/trainers/nessa.png) |
| Voltio (Gimnasio Voltaje, eléctrico) | volkner | ![](https://play.pokemonshowdown.com/sprites/trainers/volkner.png) |
| Cuarzo (Gimnasio Geoda, roca y tierra) | roark | ![](https://play.pokemonshowdown.com/sprites/trainers/roark.png) |
| Coral (Gimnasio Glaciar, hielo) | candice | ![](https://play.pokemonshowdown.com/sprites/trainers/candice.png) |
| Tesón (Gimnasio Forja, lucha) | chuck | ![](https://play.pokemonshowdown.com/sprites/trainers/chuck.png) |
| Cima (Gimnasio Cumbre, dragón y volador) | clair | ![](https://play.pokemonshowdown.com/sprites/trainers/clair.png) |
| Campeona Aurora (Liga) | cynthia | ![](https://play.pokemonshowdown.com/sprites/trainers/cynthia.png) |
| Umbra (jefe del Equipo Ocaso) | cyrus | ![](https://play.pokemonshowdown.com/sprites/trainers/cyrus.png) |
| Soldados del Equipo Ocaso | galacticgrunt / galacticgruntf | ![](https://play.pokemonshowdown.com/sprites/trainers/galacticgrunt.png) ![](https://play.pokemonshowdown.com/sprites/trainers/galacticgruntf.png) |
| Rival Álex (arrogante) | silver | ![](https://play.pokemonshowdown.com/sprites/trainers/silver.png) |
| Rival Noa (entusiasta) | barry | ![](https://play.pokemonshowdown.com/sprites/trainers/barry.png) |
| Rival Bruma (misterioso) | n | ![](https://play.pokemonshowdown.com/sprites/trainers/n.png) |
| Rival Vera (estratega) | bianca | ![](https://play.pokemonshowdown.com/sprites/trainers/bianca.png) |

**Entrenadores de las zonas** (por su título en `content/gen1.js`): Joven → youngster, Granjera → cowgirl, Cazabichos → bugcatcher, Exploradora → backpackerf, Pescador → fisherman, Nadadora → swimmerf, Científico → scientist, Mecánica → worker, Montañero → hiker, Excursionista → backpackerf, Marinero → sailor, Buceadora → scubadiver, Karateka → blackbelt, Domadora → cowgirl, Montañera → hiker, Domador de dragones → dragontamer, Médium → medium, Psíquico → psychic.

**Otros premios:** Torre → acetrainer con variante especial o veteran; Pokédex completa → oak (el profesor).

## Decisiones pendientes

- Los 12 protagonistas gratis pueden ser demasiados: se probará así.
- Precios por rareza (orientativos; se ajustan en el panel con el dinero real de los jugadores).
