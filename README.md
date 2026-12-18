# Semáforo de Equipo · SyncU

Tablero web para equipos universitarios. Se usa en el navegador, sin cuenta ni instalación en el teléfono.

## Probar la aplicación al compartir este repositorio

1. **En línea con GitHub Pages (sin instalar nada):** una vez activado GitHub Pages en el repositorio (**Settings → Pages → Source: GitHub Actions**), el flujo [deploy-pages.yml](./.github/workflows/deploy-pages.yml) publica automáticamente la aplicación en `https://<tu-usuario>.github.io/<tu-repositorio>/` (puedes fijar ese enlace en la sección *About* del repositorio).
   - La ruta raíz (`/`) abre la **landing page** con acceso a **Probar ejemplo interactivo**, **Crear nuevo trabajo** y tus **trabajos recientes**.
   - En GitHub Pages (alojamiento estático), cada persona interactúa al instante con todas las funciones del tablero guardando los cambios en el `localStorage` de su propio navegador.
2. **En la nube con GitHub Codespaces (con servidor en vivo):** el archivo [devcontainer.json](./.devcontainer/devcontainer.json) instala dependencias automáticamente (`npm ci`) y reenvía el puerto `5173`. Solo abre un Codespace y ejecuta `npm run dev`.
3. **En local (clonando el repositorio):**

```bash
git clone <url-del-repositorio>
cd <carpeta-del-repositorio>
npm ci
npm run dev
```

## Arranque local

Entorno probado con Node.js 22.22.3 y npm 10.9.8. Desde la raíz del proyecto, ejecuta `npm ci` y luego `npm run dev`. Abre la dirección que imprime Vite. Al entrar a la raíz verás la **landing page**; desde allí puedes abrir un ejemplo editable con fechas relativas, crear un trabajo desde cero o retomar tus trabajos recientes. Si recibes un enlace directo con `?sala=…`, se abrirá directamente ese tablero.

1. Pulsa **Nuevo trabajo** (el botón **+** en pantallas estrechas). Escribe un integrante y una tarea por línea. La meta opcional resta dos días naturales a la entrega. Las tareas iniciales toman la fecha de la meta, o la de entrega si no hay meta.
2. Toca el nombre del responsable para asignar manualmente, o pulsa **Repartir al azar**. Puedes volver a girar antes de confirmar. Cada tarea pendiente se sortea entre quienes tienen menos tareas acumuladas. Las que están en proceso o listas mantienen su responsable. El reparto mide cantidad de tareas, sin estimar horas ni dificultad.
3. Toca el estado para elegir **Pendiente**, **En proceso** o **Listo**. El progreso cuenta solo las tareas listas. Pulsa el título de una tarea para editarla o eliminarla. El lápiz del trabajo permite cambiar integrantes y fechas.
4. Usa **Compartir** para obtener el enlace editable. **Copiar resumen** prepara el texto del chat con avance, fechas, responsables y estados ordenados por vencimiento. Si el navegador restringe el portapapeles, aparece el texto para copiarlo manualmente.
5. Abre **Mis trabajos** (la flecha junto a SyncU en móvil) para cambiar de sala.

En cada fila, junto al lápiz, **Comentarios** muestra las notas del responsable. Para escribir, selecciona tu nombre en **Mis avisos → Quién soy**. Con **+ Subtareas** puedes desglosar la tarea y marcar cada paso al terminar. Pulsa **Guardar cambios** para compartir la actualización con el equipo. El progreso general sigue contando las tareas principales.

## Avisos del día anterior

En **Mis avisos**, cada integrante elige su nombre en su propio dispositivo. Cuando alguna de sus tareas abiertas vence mañana, el tablero muestra el título. El aviso se actualiza al cambiar de día y al recibir cambios de la sala.

En la dirección HTTP de la red local, **Añadir al calendario** descarga las tareas abiertas de esa persona con una alarma un día antes de cada vencimiento. Importa el archivo en tu calendario y habilita sus avisos. El archivo es una copia de las fechas del momento de descarga.

Con HTTPS de confianza o en localhost, los navegadores compatibles también ofrecen **Activar notificaciones**. Tras conceder permiso, el servidor comprueba las tareas cada minuto y solicita el envío de los avisos que corresponden al día anterior en la zona horaria de la suscripción. Para recibirlos con el tablero cerrado, el servidor debe seguir funcionando y tener acceso al servicio de notificaciones del navegador. Puedes cancelar los envíos desde **Mis avisos**. El navegador y el sistema controlan la entrega final.

## Prueba desde un celular en la misma red

En una red privada de confianza, detén la instancia de desarrollo si está usando los mismos datos. Ejecuta `npm run build` y luego `npm run preview -- --host 0.0.0.0`. Abre en el teléfono la URL de red que Vite indica como **Network**. El computador debe permanecer encendido y accesible desde el teléfono. Detén el servidor con Ctrl+C al terminar.

Genera el enlace desde esa dirección de red. Si ya creaste el trabajo en el computador, conserva el parámetro `?sala=…` al sustituir el origen local por la dirección de red. En un teléfono, `localhost` y `127.0.0.1` apuntan al propio teléfono. La lista de trabajos visitados depende del origen del navegador.

Cualquier persona que tenga el enlace y acceso al servidor puede ver y editar la sala. El servidor de prueba carece de cuentas, revocación de enlaces y cifrado de transporte por defecto. Usa datos de prueba y evita exponerlo a Internet.

## Datos y sincronización

- `src/contract.ts` define `Room` y el puerto `RoomStore`. `src/domain.ts` valida y calcula fechas, reparto, progreso y resumen. `src/main.tsx` integra el almacén con las vistas de `src/ui/`.
- `src/store.ts` usa `localStorage` por sala. Si se sirve únicamente el contenido estático de `dist/`, las salas nuevas quedan en el navegador y las pestañas del mismo origen reciben cambios mediante eventos de almacenamiento. En ese modo el enlace solo funciona en ese perfil y origen.
- Con `dev` y `preview`, `server/plugin.ts` habilita `GET /api/rooms/` para detección y `GET` y `PUT /api/rooms/<id>` para cada trabajo. Se guardan archivos JSON en `.enlaceclaro/`, excluido de Git. Para elegir otra ubicación, define `ENLACE_DATA_DIR` fuera de la carpeta pública. Usa un único proceso por directorio de datos.
- La sincronización consulta el servidor cada 1,5 segundos en primer plano. Cada guardado envía la versión leída. El servidor incrementa la versión o responde con 409 ante un conflicto. Si otra persona cambió la sala, revisa el estado actualizado y vuelve a aplicar tu edición. Una sala compartida sin conexión queda en modo de consulta hasta que se restablezca el servicio.
- Para conectar un proveedor en la nube se puede implementar `RoomStore` y cambiar la importación en `src/main.tsx`, o mantener el contrato HTTP con validación y control de versiones. No se configuraron servicios externos.

## Verificación

| Comando | Alcance |
| --- | --- |
| `npm test` | Pruebas de dominio con el ejecutor de Node y tsx |
| `npm run build` | TypeScript estricto y compilación Vite a `dist/` |
| `npm run test:e2e` | Playwright con Google Chrome instalado, puerto 4273 libre, directorio temporal distinto por ejecución |

Consulta el [reporte de prueba multiagente](./REPORTE.md) para ver los resultados y límites de la verificación.
