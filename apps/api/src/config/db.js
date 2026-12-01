import mongoose from "mongoose";
import dotenv from "dotenv";

dotenv.config();

// MONGO_URI tiene prioridad (tests, despliegues con auth). Si no, se construye como siempre.
// Dentro de la red de Docker Mongo escucha en 27017; DB_PORT es el puerto publicado en el host.
const uri = process.env.MONGO_URI
    || `mongodb://${process.env.DB_HOST}:${process.env.DB_INTERNAL_PORT || 27017}/${process.env.DB_NAME}`;

const connection = mongoose.connect(uri).then(() => {
    console.log("conexion satisfactoria con la base de datos");
}).catch((e) => {
    console.error("error al conectarse");
    console.error(e);
});

export default connection;
