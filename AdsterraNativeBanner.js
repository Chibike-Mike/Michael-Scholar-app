// src/components/AdsterraNativeBanner.js
import React, { useEffect, useRef } from 'react';

const AdsterraNativeBanner = () => {
  const adContainerRef = useRef(null);
  const scriptLoaded = useRef(false);
  const ADSTERRA_CONTAINER_ID = "container-4748ca7722a637c88d951af103ec38a0";
  const ADSTERRA_SCRIPT_SRC = "//pl27645388.revenuecpmgate.com/4748ca7722a637c88d951af103ec38a0/invoke.js";

  useEffect(() => {
    // Check if the container for the ad exists and the script hasn't been added yet
    if (adContainerRef.current && !scriptLoaded.current) {
      // Create a new script element
      const script = document.createElement('script');
      script.async = true; // Load script asynchronously
      script.setAttribute('data-cfasync', 'false'); // Important for Cloudflare compatibility
      script.src = ADSTERRA_SCRIPT_SRC; // Set the source URL of the Adsterra script

      // Append the script to the <body> of the HTML document
      document.body.appendChild(script);

      // Mark the script as loaded to prevent multiple additions
      scriptLoaded.current = true;

      // Optional: Clean up the script if the component unmounts
      // This helps keep the DOM clean, though ad scripts often remain active
      return () => {
        if (script.parentNode) {
          script.parentNode.removeChild(script);
        }
        scriptLoaded.current = false;
      };
    }
  }, []); // The empty array means this effect runs only once after the initial render

  return (
    <div style={{ margin: '20px auto', maxWidth: '768px', padding: '10px', backgroundColor: '#f9f9f9', border: '1px solid #eee', borderRadius: '8px', boxShadow: '0 2px 4px rgba(0,0,0,0.05)' }}>
      {/* This is the div where Adsterra's script will inject the ad content */}
      <div id={ADSTERRA_CONTAINER_ID} ref={adContainerRef}></div>
      <p style={{fontSize: '0.8em', color: '#888', textAlign: 'center', marginTop: '10px'}}>Advertisement</p>
    </div>
  );
};

export default AdsterraNativeBanner;
