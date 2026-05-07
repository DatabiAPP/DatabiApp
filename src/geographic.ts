export interface IDistrito {
  idDistrito: number;
  idCanton: number;
  nombre: string;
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
