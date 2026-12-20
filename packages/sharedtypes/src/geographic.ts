export interface IGeoRef {
  provinceId: number;
  cantonId: number;
  districtId: number;
}

export interface IDistrito {
  idDistrito: number;
  idCanton: number;
  nombre: string;
  /** Código postal costarricense (5 dígitos); no todos los distritos lo tienen cargado. */
  codigoPostal?: number;
}

export interface ICanton {
  idCanton: number;
  idProvincia: number;
  nombre: string;
}

export interface IProvincia {
  idProvincia: number;
  nombre: string;
}
