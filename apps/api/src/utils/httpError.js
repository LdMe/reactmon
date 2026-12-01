/** Error con código HTTP. Lánzalo desde rutas o controladores; el middleware de app.js lo convierte en respuesta. */
export default class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
