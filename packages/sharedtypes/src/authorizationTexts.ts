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
    organization: 'Compañía',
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
    create_company: 'Crear empresas',
    manage_roles: 'Gestionar roles y permisos',
    manage_users: 'Gestionar usuarios',
    manage_other_companies: 'Administrar otras empresas',
    read_parameters: 'Parámetros',
    read_data_sources: 'Fuentes de datos',
    read_companies: 'Empresas',
    read_users: 'Usuarios',
    read_roles: 'Roles',
    read_reports: 'Reportes',
    read_data: 'Datos',
    read_advanced_activity: 'Actividad avanzada',
    read_activity_records: 'Actividad general',
    read_detail: 'Valores anteriores y nuevos',
    read_traces: 'Trazas técnicas',
    read_resource_names: 'Nombres de usuarios y recursos',
    read_retention: 'Ver retención',
    configure_retention: 'Configurar retención',
    restore: 'Restaurar cambios',
  } satisfies Record<AuthorizationAction, string>,
  roles: {
    admin: 'Administrador',
    client: 'Empresario',
    employee: 'Empleado',
    analyst: 'Analista',
  } as Record<string, string>,
};

const authorizationTextsByLang = { es };

export function getAuthorizationTexts(lang?: string) {
  return authorizationTextsByLang[lang as keyof typeof authorizationTextsByLang] ?? authorizationTextsByLang.es;
}
