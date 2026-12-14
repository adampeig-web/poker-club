import React, { useState } from 'react';

export default function App() {
  const [players, setPlayers] = useState(['Àlex', 'Adam', 'Enric', 'Arri']);
  const [entry, setEntry] = useState(20);
  const [tab, setTab] = useState('home');
  const [games, setGames] = useState([]);
  const [name, setName] = useState('');

  const addPlayer = () => {
    if (name.trim() && !players.includes(name.trim())) {
      setPlayers([...players, name.trim()]);
      setName('');
    }
  };

  return (
    <div style={{background:'#101812',color:'#f4f4f4',minHeight:'100vh',fontFamily:'Arial',padding:24}}>
      <header style={{display:'flex',justifyContent:'space-between',alignItems:'center'}}>
        <h1>♠ POKER CLUB</h1>
        <span style={{color:'#65c18c'}}>● CLUB PRIVAT</span>
      </header>

      <nav style={{display:'flex',gap:10,flexWrap:'wrap',margin:'25px 0'}}>
        {['home','players','games'].map(t => (
          <button key={t} onClick={()=>setTab(t)} style={buttonStyle(tab===t)}>
            {{home:'Dashboard',players:'Jugadors',games:'Partides'}[t]}
          </button>
        ))}
      </nav>

      {tab === 'home' && <>
        <h2>Benvinguts al club</h2>
        <div style={gridStyle}>
          <Stat title="Jugadors" value={players.length}/>
          <Stat title="Partides" value={games.length}/>
          <Stat title="Entrada actual" value={entry+' €'}/>
        </div>
        <h3>Últimes partides</h3>
        {games.length===0 ? <p style={{color:'#999'}}>Encara no hi ha partides registrades.</p> :
          games.map(g=><p key={g.id}>{g.name} · {g.date}</p>)}
      </>}

      {tab === 'players' && <>
        <h2>Jugadors del club</h2>
        <div style={{display:'flex',gap:8}}>
          <input value={name} onChange={e=>setName(e.target.value)} placeholder="Nom del jugador" style={inputStyle}/>
          <button onClick={addPlayer} style={buttonStyle(true)}>Afegir</button>
        </div>
        {players.map(p=><div key={p} style={cardStyle}>♠ {p}</div>)}
      </>}

      {tab === 'games' && <>
        <h2>Nova partida</h2>
        <label>Valor de l'entrada (€)</label>
        <input type="number" value={entry} onChange={e=>setEntry(Number(e.target.value))} style={inputStyle}/>
        <button style={{...buttonStyle(true),display:'block',marginTop:20}}
          onClick={()=>setGames([...games,{id:Date.now(),name:'Partida '+(games.length+1),date:new Date().toLocaleDateString()}])}>
          + Crear partida
        </button>
        <p style={{color:'#aaa'}}>Jugadors disponibles: {players.join(', ')}</p>
      </>}
    </div>
  );
}

function Stat({title,value}) {
  return <div style={cardStyle}><small>{title}</small><h2>{value}</h2></div>;
}

const cardStyle = {background:'#1d2a22',padding:18,borderRadius:12,marginTop:12};
const gridStyle = {display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(130px,1fr))',gap:12};
const inputStyle = {background:'#26352b',color:'white',padding:12,border:'1px solid #45604d',borderRadius:8,marginTop:10};
const buttonStyle = active => ({background:active?'#277b4b':'#26352b',color:'white',border:0,padding:'12px 18px',borderRadius:8,cursor:'pointer'});

// Initial production deployment


