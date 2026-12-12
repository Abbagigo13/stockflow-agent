import { useState } from "react";

import "./App.css";

import Landing from "./pages/Landing";
import Terminal from "./pages/Terminal";
import Agent from "./pages/Agent";
import Stock from "./pages/Stock";
import Onchain from "./pages/Onchain";

import { useWallet } from "./hooks/useWallet";

function App() {
  const [page, setPage] = useState("landing");
  const [selectedSymbol, setSelectedSymbol] = useState("NVDAx");
  const [agentAutoRunKey, setAgentAutoRunKey] = useState(0);
  const [mobileOpen, setMobileOpen] = useState(false);

  const {
    address,
    connected,
    connecting,
    error: walletError,
    connectWallet,
    disconnectWallet,
  } = useWallet();

  function navigate(nextPage, symbol = selectedSymbol, options = {}) {
    setSelectedSymbol(symbol);
    setPage(nextPage);
    setMobileOpen(false);

    if (nextPage === "agent" && options?.autoRun) {
      setAgentAutoRunKey((k) => k + 1);
    }

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  if (page === "terminal") {
    return (
      <Terminal
        onNavigate={navigate}
        onSelectStock={(symbol) => navigate("stock", symbol)}
        address={address}
        connected={connected}
        connecting={connecting}
        walletError={walletError}
        onConnect={connectWallet}
        onDisconnect={disconnectWallet}
      />
    );
  }

  if (page === "agent") {
    return (
      <Agent
        onNavigate={navigate}
        onSelectStock={(symbol) => navigate("stock", symbol)}
        initialSymbol={selectedSymbol}
        autoRunKey={agentAutoRunKey}
        address={address}
        connected={connected}
        connecting={connecting}
        walletError={walletError}
        onConnect={connectWallet}
        onDisconnect={disconnectWallet}
      />
    );
  }

  if (page === "stock") {
    return (
      <Stock
        symbol={selectedSymbol}
        onBack={() => navigate("terminal")}
        onOpenAgent={(sym) =>
          navigate("agent", sym || selectedSymbol, { autoRun: true })
        }
      />
    );
  }

  if (page === "onchain") {
    return (
      <Onchain
        onNavigate={navigate}
        onSelectStock={(symbol) => navigate("stock", symbol)}
        address={address}
        connected={connected}
        connecting={connecting}
        walletError={walletError}
        onConnect={connectWallet}
        onDisconnect={disconnectWallet}
      />
    );
  }

  return (
    <Landing
      onLaunch={() => navigate("terminal")}
      onOpenAgent={() => navigate("agent")}
      mobileOpen={mobileOpen}
      setMobileOpen={setMobileOpen}
    />
  );
}

export default App;