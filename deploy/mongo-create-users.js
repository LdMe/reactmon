// Crea (si no existen) el usuario administrador y el de la aplicación en una base de datos
// que ya tiene datos y se arrancó sin autenticación. Lo usa deploy/mongo-create-users.sh.
const env = process.env;
const admin = db.getSiblingDB('admin');
if (!admin.getUser(env.MONGO_INITDB_ROOT_USERNAME)) {
    admin.createUser({ user: env.MONGO_INITDB_ROOT_USERNAME, pwd: env.MONGO_INITDB_ROOT_PASSWORD, roles: ['root'] });
    print(`Usuario administrador ${env.MONGO_INITDB_ROOT_USERNAME} creado`);
} else {
    print(`El usuario administrador ${env.MONGO_INITDB_ROOT_USERNAME} ya existía`);
}
const app = db.getSiblingDB(env.DB_NAME);
if (!app.getUser(env.MONGO_APP_USER)) {
    app.createUser({ user: env.MONGO_APP_USER, pwd: env.MONGO_APP_PASSWORD, roles: [{ role: 'readWrite', db: env.DB_NAME }] });
    print(`Usuario ${env.MONGO_APP_USER} creado en ${env.DB_NAME}`);
} else {
    print(`El usuario ${env.MONGO_APP_USER} ya existía`);
}
