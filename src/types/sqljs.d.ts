declare module 'sql.js' {
  export interface SqlValueMap {
    [key: string]: number | string | Uint8Array | null;
  }

  export interface Statement {
    bind(values?: Array<number | string | Uint8Array | null>): boolean;
    step(): boolean;
    getAsObject(params?: Array<number | string | Uint8Array | null>): SqlValueMap;
    free(): boolean;
  }

  export interface Database {
    run(sql: string, params?: Array<number | string | Uint8Array | null>): Database;
    prepare(sql: string): Statement;
    export(): Uint8Array;
    close(): void;
  }

  export interface SqlJsStatic {
    Database: new (data?: ArrayLike<number> | Buffer | null) => Database;
  }

  export default function initSqlJs(config?: { locateFile?: (file: string) => string }): Promise<SqlJsStatic>;
}
