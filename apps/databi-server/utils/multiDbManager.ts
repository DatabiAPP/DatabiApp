import mongoose from 'mongoose';

/**
 * MultiDbManager
 *
 * Singleton que gestiona conexiones a múltiples bases de datos MongoDB
 * dentro del mismo cluster. Es completamente agnóstico al entorno:
 * siempre recibe la URI completa ya construida desde fuera.
 *
 * Flujo actual (GEO_CR):
 *   GEO_MONGO_URI (env) → MultiDbManager.getConnection(uri, 'GEO_CR')
 *
 * Flujo futuro (clientes dinámicos):
 *   CompanyService consulta DATABI → obtiene credenciales + dbName
 *     → construye URI → MultiDbManager.getConnection(uri, clientDbName)
 */
export class MultiDbManager {
  private static _instance: MultiDbManager | undefined;
  private connections: Map<string, mongoose.Connection>;

  private constructor() {
    this.connections = new Map<string, mongoose.Connection>();
  }

  static getInstance(): MultiDbManager {
    if (!MultiDbManager._instance) {
      MultiDbManager._instance = new MultiDbManager();
    }
    return MultiDbManager._instance;
  }

  /**
   * Verifica si ya existe una entrada en el Map para esta BD.
   */
  hasConnection(dbName: string): boolean {
    return this.connections.has(dbName);
  }

  /**
   * Obtiene (o crea) una conexión a la BD especificada.
   * Reutiliza la conexión si ya existe y está abierta.
   *
   * @param uri   URI completa de MongoDB ya construida (incluye nombre de BD)
   * @param dbName Identificador lógico para la conexión en el Map
   * @param options Opciones adicionales de Mongoose (ej. maxPoolSize)
   */
  getConnection(
    uri: string,
    dbName: string,
    options?: mongoose.ConnectOptions
  ): mongoose.Connection {
    const existing = this.connections.get(dbName);

    // readyState 1 = connected, 2 = connecting.
    // En ambos casos reutilizamos: Mongoose buferea los queries hasta que
    // la conexión esté lista, evitando conexiones duplicadas en Vercel
    // cuando dos requests llegan antes de que la primera esté establecida.
    if (existing && (existing.readyState === 1 || existing.readyState === 2)) {
      return existing;
    }

    const conn = mongoose.createConnection(uri, options);

    conn.on('connected', () => {
      console.log(`[MultiDbManager] Conectado a BD: ${dbName}`);
    });

    conn.on('error', err => {
      console.error(`[MultiDbManager] Error en BD "${dbName}":`, err);
    });

    conn.on('disconnected', () => {
      console.warn(
        `[MultiDbManager] Desconectado de BD: ${dbName} — Mongoose reconectará automáticamente`
      );
      // No eliminamos del Map: Mongoose maneja la reconexión automáticamente
    });

    this.connections.set(dbName, conn);
    return conn;
  }

  /**
   * Obtiene un Model de Mongoose registrado en la conexión de la BD indicada.
   * Si el modelo ya existe en esa conexión, lo reutiliza.
   *
   * @param dbName    Identificador lógico de la BD (debe existir en el Map)
   * @param modelName Nombre del modelo/colección
   * @param schema    Schema de Mongoose
   */
  getModel<T>(dbName: string, modelName: string, schema: mongoose.Schema): mongoose.Model<T> {
    const conn = this.connections.get(dbName);

    if (!conn) {
      throw new Error(
        `[MultiDbManager] No existe conexión para BD "${dbName}". Llama getConnection() primero.`
      );
    }

    // Reutilizar modelo si ya está registrado en esta conexión
    if (conn.models[modelName]) {
      return conn.models[modelName] as mongoose.Model<T>;
    }

    return conn.model<T>(modelName, schema);
  }

  /**
   * Cierra una conexión específica y la elimina del Map.
   */
  async closeConnection(dbName: string): Promise<void> {
    const conn = this.connections.get(dbName);
    if (conn) {
      await conn.close();
      this.connections.delete(dbName);
      console.log(`[MultiDbManager] Conexión cerrada: ${dbName}`);
    }
  }

  /**
   * Cierra todas las conexiones gestionadas.
   */
  async closeAll(): Promise<void> {
    for (const [dbName, conn] of this.connections) {
      await conn.close();
      console.log(`[MultiDbManager] Conexión cerrada: ${dbName}`);
    }
    this.connections.clear();
  }
}
