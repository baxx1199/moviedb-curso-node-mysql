import mysql from 'mysql2/promise'

const DEFAULT_CONFIG = {
  host: 'localhost',
  user: 'root',
  password: '',
  port: 3306,
  database: 'moviesdb'
}

const connectionstring = process.env.DATABASE_URL ?? DEFAULT_CONFIG
const connetion = await mysql.createConnection(connectionstring)

export class MovieModel {
  static async getAll ({ genre }) {
    if (genre) {
    // code
      const lowerGenre = genre.toLowerCase()

      const [genres] = await connetion.query('SELECT id, name FROM genre WHERE LOWER(name) = ?;', [lowerGenre])

      if (genres.length === 0) return []

      const [{ id }] = genres

      if (!id) return []

      const [movies] = await connetion.query(`
        SELECT 
        m.title, 
        m.year, 
        m.duration, 
        m.poster, 
        m.rate, 
        BIN_TO_UUID(m.id) id 
        FROM movie m
        INNER JOIN movie_genres mg
            ON m.id = mg.movie_id 
        INNER JOIN genre g
            ON mg.genre_id = g.id
        WHERE g.id = ?;
        `, [id])

      return movies
    }

    const [movies] = await connetion.query(
      'SELECT title, year, duration, poster, rate, BIN_TO_UUID(id) id FROM movie;'
    )
    console.log(movies)
    return movies
  }

  static async getID ({ id }) {
    console.log(id)
    const [movie] = await connetion.query(`
        SELECT 
        title, 
        year, 
        duration, 
        poster, 
        rate, 
        BIN_TO_UUID(id) id FROM movie WHERE id = UUID_TO_BIN(?);
        `, [id])

    console.log(movie)
    return movie
  }

  static async create ({ input }) {
    const {
      genre: genreInput,
      title,
      year,
      duration,
      director,
      rate,
      poster
    } = input
    // Crea una uuid unico
    const [uuidResult] = await connetion.query('SELECT UUID() uuid;')
    // Extrae solo el id unico
    const [{ uuid }] = uuidResult

    try {
      // Crea la pelicula
      await connetion.query(`
        INSERT INTO movie (id, title, year, director, duration, poster, rate)
        VALUES (UUID_TO_BIN("${uuid}"), ?,?,?,?,?,?);
        `, [title, year, director, duration, poster, rate])

      // Crea los generos que no existan, si ya existen los ignora
      await connetion.query(`
        INSERT IGNORE INTO genre (name)
        VALUES ?;
        `, [genreInput.map(g => [g.toLowerCase()])])

      // Recupera los id de los genros
      const [genreRows] = await connetion.query(`
        SELECT id FROM genre WHERE name IN (?);
        `, [genreInput.map(g => g.toLowerCase())])

      // Agrega las conecciones de los generos con las peliculas
      for (const g of genreRows) {
        await connetion.query(`
        INSERT IGNORE INTO movie_genres (movie_id, genre_id)
        VALUES (UUID_TO_BIN(?), ?)
      `, [uuid, g.id])
      }
    } catch (e) {
      throw new Error('creating error ' + e)
    }

    // Devuelve la pelicula creada
    const [movie] = await connetion.query(`
        SELECT 
        title, 
        year, 
        duration, 
        poster, 
        rate, 
        BIN_TO_UUID(id) id FROM movie WHERE id = UUID_TO_BIN("${uuid}")
        `)
    return movie
  }

  static async delete ({ id }) {
    try {
      await connetion.query(`
         DELETE FROM movie_genres WHERE movie_id = UUID_TO_BIN(?);
        `, [id])
      const [result] = await connetion.query(`
        DELETE FROM movie WHERE id = UUID_TO_BIN(?);
        `, [id])
      return result.affectedRows > 0
    } catch (e) {
      console.log('Delete error')
      return false
    }
  }

  static async update ({ id, input }) {
    const fields = []
    const values = []

    for (const [key, value] of Object.entries(input)) {
      fields.push(`${key} = ?`)
      values.push(value)
    }
    values.push(id)

    if (fields.length === 0) return false
    try {
      const [result] = await connetion.query(`
      UPDATE movie SET ${fields.join(', ')}
      WHERE id = UUID_TO_BIN(?)
      `, values)

      return result.affectedRows > 0
    } catch (e) {
      throw new Error('Update error')
    }
  }
}
