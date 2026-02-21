import express from "express";
import fetch from "node-fetch";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5000;

/* ===================================================
   API: GENERAR PLAN COMPLETO
=================================================== */

app.post("/api/plan", async (req, res) => {

  const { ciudad, dias, personas, fecha } = req.body;

  if(!ciudad || !dias || !personas){
    return res.status(400).json({ error: "Faltan datos" });
  }

  try {

    // 🔹 1. Coordenadas ciudad (OpenTripMap)
    const geoRes = await fetch(
      `https://api.opentripmap.com/0.1/en/places/geoname?name=${ciudad}&apikey=${process.env.OPENTRIP_KEY}`
    );

    const geo = await geoRes.json();

    if(!geo.lat){
      return res.status(404).json({ error: "Ciudad no encontrada" });
    }

    const { lat, lon } = geo;

    // 🔹 2. Lugares turísticos reales
    const lugaresRes = await fetch(
      `https://api.opentripmap.com/0.1/en/places/radius?radius=5000&lon=${lon}&lat=${lat}&rate=3&format=json&apikey=${process.env.OPENTRIP_KEY}`
    );

    const lugaresData = await lugaresRes.json();

    // 🔹 3. Restaurantes reales
    const restRes = await fetch(
      `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lon}&radius=3000&type=restaurant&key=${process.env.GOOGLE_KEY}`
    );

    const restData = await restRes.json();

    // 🔹 4. Multiplicador temporada
    let mult = 1;
    if(fecha){
      const mes = new Date(fecha).getMonth() + 1;
      if([6,7,8].includes(mes)) mult = 1.3;
      if([4,5,9,10].includes(mes)) mult = 1.15;
    }

    // 🔹 5. Estimaciones realistas
    const vuelo = Math.round(350 * personas * mult);
    const hotel = Math.round(140 * dias * personas * mult);

    res.json({
      lugares: lugaresData.slice(0, 15),
      restaurantes: restData.results?.slice(0, 8) || [],
      vuelo,
      hotel
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Error generando viaje" });
  }

});

/* ===================================================
   FRONTEND INTEGRADO
=================================================== */

app.get("/", (req, res) => {

res.send(`
<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Easy Travel Planner Global</title>
<style>
body{font-family:Arial;background:#f4f6fa;padding:20px}
input,button{width:100%;padding:10px;margin:8px 0}
.card{background:white;padding:15px;margin-top:15px;border-radius:8px}
.price{float:right;font-weight:bold;color:#0d47a1}
.total{font-size:18px;font-weight:bold;margin-top:10px}
</style>
</head>
<body>

<h2>Easy Travel Planner Global 🌍</h2>

<input type="text" id="origen" placeholder="Origen">
<input type="text" id="destino" placeholder="Ciudad destino">
<input type="date" id="fecha">
<input type="number" id="dias" placeholder="Días">
<input type="number" id="personas" placeholder="Personas">

<button onclick="generar()">Generar Itinerario</button>

<div id="resultado"></div>

<script>

async function generar(){

const ciudad = document.getElementById("destino").value;
const dias = parseInt(document.getElementById("dias").value);
const personas = parseInt(document.getElementById("personas").value);
const fecha = document.getElementById("fecha").value;

if(!ciudad || !dias || !personas){
  alert("Completa todos los campos");
  return;
}

const response = await fetch("/api/plan", {
  method: "POST",
  headers: {"Content-Type": "application/json"},
  body: JSON.stringify({ ciudad, dias, personas, fecha })
});

const data = await response.json();

if(data.error){
  alert(data.error);
  return;
}

let html = "";
let totalActividades = 0;

for(let i=0;i<dias;i++){

html += '<div class="card"><h3>Día '+(i+1)+'</h3>';

if(i === dias-1){

html += '<p>10:00 Día libre para explorar la ciudad</p>';
html += '<p>21:00 Cena en '+(data.restaurantes[0]?.name || "Restaurante local")+
'<span class="price">€45</span></p>';
totalActividades += 45;

}else{

for(let j=0;j<3;j++){
const lugar = data.lugares[(i*3+j) % data.lugares.length];
html += '<p>'+(10+j*3)+':00 '+(lugar?.name || "Actividad turística")+
'<span class="price">€25</span></p>';
totalActividades += 25;
}

html += '<p>21:00 Cena en '+(data.restaurantes[i % data.restaurantes.length]?.name || "Restaurante recomendado")+
'<span class="price">€45</span></p>';
totalActividades += 45;
}

html += '</div>';
}

html += '<div class="card">';
html += '<p>Vuelo estimado: €'+data.vuelo+'</p>';
html += '<p>Hotel estimado: €'+data.hotel+'</p>';
html += '<p class="total">TOTAL APROXIMADO: €'+(totalActividades + data.vuelo + data.hotel)+'</p>';
html += '</div>';

document.getElementById("resultado").innerHTML = html;

}

</script>
</body>
</html>
`);

});

/* ===================================================
   INICIAR SERVIDOR
=================================================== */

app.listen(PORT, () => {
  console.log("Servidor activo en puerto " + PORT);
});
