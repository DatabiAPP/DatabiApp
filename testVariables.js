const companyTest = {
  name: "Empresa Test",
  businessesId: [
    {
      name: "Sucursal Central",
      roles: [
        {
          name: "admin",
          permissions: [
            { name: "read_reports" },
            { name: "write_config" },
            { name: "manage_users" }
          ]
        },
        {
          name: "viewer",
          permissions: [
            { name: "read_reports" }
          ]
        }
      ],
      recipes: [
        {
          name: "Reporte de Ventas",
          description: "Genera un resumen de ventas por sucursal",
          queryTemplate: {
            type: "sql",
            query: "SELECT * FROM ventas WHERE sucursal_id = :sucursalId"
          }
        },
        {
          name: "Reporte de Inventario",
          description: "Lista de inventario actual por producto",
          queryTemplate: {
            type: "sql",
            query: "SELECT * FROM inventario WHERE sucursal_id = :sucursalId"
          }
        }
      ]
    },
    {
      name: "Sucursal Norte",
      roles: [
        {
          name: "manager",
          permissions: [
            { name: "read_reports" },
            { name: "write_config" }
          ]
        }
      ],
      recipes: [
        {
          name: "Reporte de Stock",
          description: "Control de stock de productos",
          queryTemplate: {
            type: "sql",
            query: "SELECT * FROM stock WHERE sucursal_id = :sucursalId"
          }
        }
      ]
    }
  ]
};

//createCompany(companyTest).then(company => {console.log('Company created:', company)}).catch(err => console.error(err));
