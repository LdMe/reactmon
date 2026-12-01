// Se ejecuta solo al crear un directorio de datos vacío (instalación nueva).
// Crea el usuario de la aplicación con permisos solo sobre su base de datos.
const dbName = process.env.DB_NAME || 'nodejsmon';
db.getSiblingDB(dbName).createUser({
    user: process.env.MONGO_APP_USER,
    pwd: process.env.MONGO_APP_PASSWORD,
    roles: [{ role: 'readWrite', db: dbName }],
});
print(`Usuario ${process.env.MONGO_APP_USER} creado en ${dbName}`);
