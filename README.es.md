# Interactive Maps for GTA 6

[English](README.md) · [Русский](README.ru.md) · **Español** · [中文](README.zh.md)

Mapa de fans no oficial de Leonida para Grand Theft Auto VI: armas únicas, cartas coleccionables, perdibles por capítulo, secretos y animales, con rutas que puedes planear y marcar. Sitio estático, sin servidor ni compilación.

> **Proyecto de fans no oficial.** Sin relación con Rockstar Games ni Take-Two Interactive y sin su aprobación. Grand Theft Auto y los nombres relacionados son marcas de Take-Two Interactive. La imagen del mapa pertenece a Rockstar Games y **no** está en este repositorio: la app carga la vista previa alojada por Rockstar o tu copia local del mapa oficial.

## Funciones

- **Capas:** armas únicas, perdibles (capítulos 1–5), cartas, colecciones, secretos y easter eggs, animales, vehículos únicos, cada una con su progreso.
- **Capítulos:** elige en qué capítulo vas; «solo lo disponible en mi capítulo» oculta el resto y el modo spoiler difumina u oculta lo de capítulos posteriores.
- **Avisos de punto sin retorno** con la lista de perdibles pendientes y sus plazos.
- **Ficha de cada marcador:** fuentes con enlace, estado, capítulos, si es perdible, precisión de la posición, botones *Recogido*, *Lo encontré aquí*, *Aquí no está*, *+ A la ruta* y campo para coordenadas exactas del juego.
- **Rutas:** recomendadas por capítulo y condado y la tuya, ordenadas con vecino más cercano + 2-opt + Or-opt desde el punto de inicio que elijas; coche, barco o helicóptero.
- **Estado en la URL, cuatro idiomas de interfaz, PWA** y app de Windows con modo superposición (siempre encima, opacidad, clics a través, atajos Alt+Shift+M / Alt+Shift+C).

## Límites

Las posiciones son **aproximadas**: los marcadores se colocan en la zona descrita, leída del mapa oficial, hasta que alguien los compruebe en el juego. No se copian datos de MapGenie, GTABase, GTABoss ni otros mapas; los datos se cuentan con nuestras palabras a partir de guías públicas, con enlace a cada fuente.

## Uso local

```bash
python -I tools/serve.py 8137
```

Mapa en alta resolución: descárgalo tú desde <https://www.rockstargames.com/VI/media> y ejecuta `python -I tools/make_tiles.py ruta/al/mapa.jpg`. Las teselas van a `map-local/`, que git ignora.

## Rendimiento

Canvas, agrupación por nivel de zoom, rejilla espacial, listas virtualizadas, carga bajo demanda. Presupuesto: percentil 95 por debajo de 16,7 ms con 10.000 marcadores; medido 1,1 ms (10.000) y 1,4 ms (20.000) con `tools/perf.html#auto`.

## Licencia

Código MIT; textos propios de los marcadores CC BY 4.0. La imagen del mapa, los nombres y las marcas pertenecen a sus dueños.

El mapa base por defecto es el mapa del juego: **GTA VI Map Tiles (CC BY 4.0) — https://map.gtadb.org**, sin cambios, copia en [WartBan/gta6-map-tiles](https://github.com/WartBan/gta6-map-tiles) (`gtadb/day/`). El póster de Rockstar con los nombres de los barrios sigue disponible en ajustes («Mapa base»).

Posiciones de los marcadores: la mayoría vienen de datos abiertos — **Open GTA 6 Map (fbritoferreira), CC BY 4.0** — https://github.com/fbritoferreira/gta6 — y los de nivel de edificio de **GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org**. Cada tarjeta enlaza la entrada exacta.
