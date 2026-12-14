import express from "express";
import cors from "cors";
import 'dotenv/config';
import { MongoClient, ObjectId } from 'mongodb';


const app=express();
const PORT=process.env.PORT || 8000;

app.use(express.json());
app.use(cors());


// Database Connection

const client=new MongoClient(process.env.MONGO_DB_URI);
export async function connectToMongoDB() {
  try {
    await client.connect();
    console.log("You successfully connected to MongoDB!");
    return client;
  } catch (err) {
    console.dir(err);
  }
}

const connectedClient = await connectToMongoDB();
const database = connectedClient.db('pizzahubdb');
const users=database.collection('user')


app.get('/',(req,res)=>{
    res.send('Server is running');
})

// USERS RELATED APIS

app.get('/users', async (req, res) => {
  const cursor = users.find({});
  const result = await cursor.toArray();
  res.send(result);
})

app.listen(PORT,()=>{
    console.log(`Server is running on port ${PORT}`);
})