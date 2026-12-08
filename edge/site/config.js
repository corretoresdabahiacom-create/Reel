// Preencha com os dados públicos do seu app web no Firebase
// (Console Firebase > Configurações do projeto > Seus apps > Configuração do SDK) e o endereço do seu Worker.
window.NEXUS = Object.assign({
  firebase: { apiKey: "COLE_AQUI", authDomain: "nexusreel-40050.firebaseapp.com", projectId: "nexusreel-40050", appId: "COLE_AQUI" },
  api: ""   // vazio = o site e a API estão no mesmo Worker (padrão). Só preencha se hospedar o site em outro lugar.
}, window.NEXUS || {});
