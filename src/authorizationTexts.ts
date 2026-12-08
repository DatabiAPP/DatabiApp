import type { AuthorizationAction, AuthorizationResource } from './authorization.js';

const es = {
  resources: {
    report: 'Reportes',
    report_template: 'Plantillas de reportes',
    report_snapshot: 'Archivos de reportes',
    data_viewer: 'Visor de datos',
    virtual_parameter: 'Parámetros',
    data_source: 'Fuentes de datos',
    company_settings: 'Ajustes de empresa',
    company_membership: 'Usuarios y roles de empresa',
    log: 'Registros de actividad',
  } satisfies Record<AuthorizationResource, string>,
  actions: {
    read: 'Leer',
    run: 'Ejecutar',
    export: 'Exportar',
    create: 'Crear',
    update: 'Editar',
    delete: 'Eliminar',
    download: 'Descargar',
    sync: 'Sincronizar',
    assign: 'Asignar roles',
    manage: 'Administrar',
    read_parameters: 'Leer registros de parámetros',
    read_data_sources: 'Leer registros de fuentes de datos',
    read_companies: 'Leer registros de empresas',
    read_users: 'Leer registros de usuarios',
    read_roles: 'Leer registros de roles',
    read_reports: 'Leer registros de reportes',
    read_data: 'Leer registros de datos',
    read_advanced_activity: 'Ver actividad avanzada',
    read_activity_records: 'Leer registros de actividad',
    read_detail: 'Leer valores anteriores y nuevos',
    read_traces: 'Leer trazas técnicas',
    read_resource_names: 'Ver nombres de usuarios y recursos en los registros de actividad',
    read_retention: 'Leer retención',
    configure_retention: 'Configurar retención',
    restore: 'Restaurar cambios',
  } satisfies Record<AuthorizationAction, string>,
  roles: {
    admin: 'Admin',
    client: 'Empresario',
    employee: 'Empleado',
    analyst: 'Analista',
  } as Record<string, string>,
};

const authorizationTextsByLang = { es };

export function getAuthorizationTexts(lang?: string) {
  return authorizationTextsByLang[lang as keyof typeof authorizationTextsByLang] ?? authorizationTextsByLang.es;
}
