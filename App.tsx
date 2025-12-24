import React, { useState } from 'react';
import ChristmasTreeCanvas from './components/ChristmasTreeCanvas';
import UIOverlay from './components/UIOverlay';

const App: React.FC = () => {
  const [uiVisible, setUiVisible] = useState(true);
  const [status, setStatus] = useState("Initializing System...");
  const [photoMeshes, setPhotoMeshes] = useState<any[]>([]); // We hold ref to meshes mostly for logic, managed inside Canvas

  const toggleUI = () => setUiVisible(!uiVisible);

  return (
    <div className="relative w-full h-screen bg-black overflow-hidden flex items-center justify-center">
      {/* 3D Scene and Logic Layer */}
      <ChristmasTreeCanvas 
        setStatus={setStatus} 
        uiVisible={uiVisible}
      />

      {/* HTML UI Layer */}
      <UIOverlay 
        visible={uiVisible} 
        toggleUI={toggleUI} 
        status={status}
      />
    </div>
  );
};

export default App;