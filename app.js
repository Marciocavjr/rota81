/* =========================================
   ROTA81
   Controle de quilometragem e abastecimento
========================================= */


/* =========================================
1. CONFIGURAÇÃO DO SUPABASE
========================================= */

// Insira os dados do seu projeto Supabase.

const SUPABASE_URL = "https://cceyhfahdniuqapicglr.supabase.co";

const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjZXloZmFoZG5pdXFhcGljZ2xyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcyNDgwMTMsImV4cCI6MjExMjgyNDAxM30.UPLNK1FJBXtfEeSO9vCNrd8tXmu8ALpF-ecNjde8S-8";

// Cria a conexão com o Supabase.
const supabaseClient = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);


/* =========================================
2. ELEMENTOS PRINCIPAIS
========================================= */

const loginSection = document.getElementById("loginSection");
const appSection = document.getElementById("appSection");

const loginForm = document.getElementById("loginForm");
const logoutButton = document.getElementById("logoutButton");

let isAppLoaded = false;


/* =========================================
3. FUNÇÕES AUXILIARES
========================================= */

// Retorna a data atual no formato YYYY-MM-DD.
// Utilizamos essa função para evitar problemas
// de diferença de fuso horário.

function getLocalDate() {

    const now = new Date();

    const year = now.getFullYear();

    const month = String(now.getMonth() + 1).padStart(2, "0");

    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


// Exibe mensagens na tela.

function showMessage(elementId, message, type) {

    const element = document.getElementById(elementId);

    element.textContent = message;

    element.className = "message " + type;

}


// Formata uma data para o padrão brasileiro.

function formatDate(date) {

    if (!date) return "-";

    const [year, month, day] = date.split("-");

    return `${day}/${month}/${year}`;

}


// Formata valores monetários.

function formatMoney(value) {

    return Number(value).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });

}


/* =========================================
4. AUTENTICAÇÃO
========================================= */

// Realiza o login do usuário.

loginForm.addEventListener("submit", async function(event) {

    event.preventDefault();

    const email = document.getElementById("loginEmail").value;

    const password = document.getElementById("loginPassword").value;

    showMessage("loginMessage", "Entrando...", "info");

    const { error } = await supabaseClient.auth.signInWithPassword({
        email: email,
        password: password
    });

    if (error) {

        console.error(error);

        showMessage(
            "loginMessage",
            "Erro ao entrar: " + error.message,
            "error"
        );

        return;
    }

    showMessage(
        "loginMessage",
        "Login realizado com sucesso!",
        "success"
    );

});


// Realiza o logout.

logoutButton.addEventListener("click", async function() {

    const { error } = await supabaseClient.auth.signOut();

    if (error) {

        console.error(error);

        alert("Erro ao sair: " + error.message);

    }

});


// Controla a exibição das telas de acordo
// com o estado da autenticação.

async function updateApplication(session) {

    if (session) {

        loginSection.hidden = true;

        appSection.hidden = false;

        const dailyDate = document.getElementById("dailyDate");

        const fuelDate = document.getElementById("fuelDate");

        // Define a data atual somente se o campo estiver vazio.
        // Assim, a data escolhida pelo usuário é preservada.

        if (!dailyDate.value) {

            dailyDate.value = getLocalDate();

        }

        if (!fuelDate.value) {

            fuelDate.value = getLocalDate();

        }

        // Carrega os dados apenas uma vez por sessão, evitando
        // resetar os campos quando o usuário voltar para a aba.

        if (!isAppLoaded) {

            isAppLoaded = true;

            await loadDailyRecord();

            await loadHistory();

        }

    } else {

        isAppLoaded = false;

        document.getElementById("dailyDate").value = "";

        document.getElementById("fuelDate").value = "";

        loginSection.hidden = false;

        appSection.hidden = true;

    }

}


// Verifica se existe uma sessão ativa.

async function checkSession() {

    const { data, error } = await supabaseClient.auth.getSession();

    if (error) {

        console.error(error);

        return;
    }

    await updateApplication(data.session);

}


// Monitora alterações no login.

supabaseClient.auth.onAuthStateChange(function(event, session) {

    updateApplication(session);

});


checkSession();


/* =========================================
5. REGISTRO DIÁRIO INDEPENDENTE
========================================= */

// Busca os dados da data selecionada.

async function loadDailyRecord() {

    const date = document.getElementById("dailyDate").value;

    if (!date) return;

    const { data, error } = await supabaseClient
        .from("registros_diarios")
        .select("*")
        .eq("data_registro", date)
        .maybeSingle();

    if (error) {

        console.error(error);

        showMessage(
            "dailyMessage",
            "Erro ao carregar registro: " + error.message,
            "error"
        );

        return;
    }

    // Se já existir um registro, preenche os campos.
    // Caso contrário, deixa os campos vazios.

    document.getElementById("kmExit").value =
        data?.km_saida ?? "";

    document.getElementById("kmArrival").value =
        data?.km_chegada ?? "";

}


// Quando o usuário mudar a data,
// carregamos os dados daquele dia.

document.getElementById("dailyDate").addEventListener(
    "change",
    loadDailyRecord
);


// Salva somente a quilometragem informada.
//
// column: coluna do banco que será atualizada.
// inputId: campo HTML que contém o valor.
// buttonId: botão que iniciou o salvamento.

async function saveDailyValue(column, inputId, buttonId) {

    const button = document.getElementById(buttonId);

    const date = document.getElementById("dailyDate").value;

    const inputValue = document.getElementById(inputId).value;


    // Verifica se os campos foram preenchidos.

    if (!inputValue || !date) {

        showMessage(
            "dailyMessage",
            "Informe a data e a quilometragem.",
            "error"
        );

        return;
    }


    const km = Number(inputValue);


    // Verifica se a quilometragem é válida.

    if (!Number.isFinite(km) || km < 0) {

        showMessage(
            "dailyMessage",
            "Informe uma quilometragem válida.",
            "error"
        );

        return;
    }


    // Evita cliques repetidos durante o salvamento.

    button.disabled = true;

    button.textContent = "Salvando...";


    // Cria um objeto contendo somente
    // a coluna que queremos salvar.

    const record = {

        data_registro: date,

        [column]: km

    };


    console.log("Data selecionada para gravação:", date);

    console.log("Dados enviados ao Supabase:", record);


    // O upsert faz duas coisas:
    // 1. Insere um registro se ele ainda não existir.
    // 2. Atualiza o registro se a data já existir.
    //
    // A outra quilometragem não é enviada no objeto,
    // portanto permanece preservada no banco.

    const { error } = await supabaseClient
        .from("registros_diarios")
        .upsert(record, {
            onConflict: "user_id,data_registro"
        });


    // Reativa o botão.

    button.disabled = false;

    button.textContent = column === "km_saida"
        ? "Registrar saída"
        : "Registrar chegada";


    if (error) {

        console.error(error);

        showMessage(
            "dailyMessage",
            "Não foi possível salvar: " + error.message,
            "error"
        );

        return;
    }


    showMessage(
        "dailyMessage",
        "Registro salvo com sucesso!",
        "success"
    );


    // Atualiza os campos e o histórico.

    await loadDailyRecord();

    await loadHistory();

}


// Botão para registrar a saída.

document.getElementById("saveExitButton").addEventListener(
    "click",
    function() {

        saveDailyValue(
            "km_saida",
            "kmExit",
            "saveExitButton"
        );

    }
);


// Botão para registrar a chegada.

document.getElementById("saveArrivalButton").addEventListener(
    "click",
    function() {

        saveDailyValue(
            "km_chegada",
            "kmArrival",
            "saveArrivalButton"
        );

    }
);


/* =========================================
6. REGISTRO DE ABASTECIMENTO
========================================= */

const fuelForm = document.getElementById("fuelForm");


fuelForm.addEventListener("submit", async function(event) {

    event.preventDefault();


    // Captura os valores do formulário.

    const date = document.getElementById("fuelDate").value;

    const km = Number(document.getElementById("fuelKm").value);

    const fuelType = document.getElementById("fuelType").value;

    const liters = Number(document.getElementById("fuelLiters").value);

    const price = Number(document.getElementById("fuelPrice").value);

    const station = document.getElementById("gasStation").value.trim();

    const fullTank = document.getElementById("fullTank").checked;

    const notes = document.getElementById("fuelNotes").value.trim();


    // Validação dos dados.

    if (
        !date ||
        !fuelType ||
        !Number.isFinite(km) ||
        !Number.isFinite(liters) ||
        !Number.isFinite(price) ||
        km < 0 ||
        liters <= 0 ||
        price <= 0
    ) {

        showMessage(
            "fuelMessage",
            "Verifique os dados do abastecimento.",
            "error"
        );

        return;
    }


    // Calcula o valor total do abastecimento.

    const total = liters * price;


    // Monta o objeto que será enviado ao Supabase.

    const fuelRecord = {

        data_abastecimento: date,

        km_abastecimento: km,

        litros: liters,

        preco_litro: price,

        combustivel: fuelType,

        tanque_completo: fullTank,

        posto: station || null,

        observacoes: notes || null

    };


    console.log("Abastecimento enviado ao Supabase:", fuelRecord);


    const fuelButton = fuelForm.querySelector("button[type='submit']");

    fuelButton.disabled = true;

    fuelButton.textContent = "Salvando...";


    // Insere o abastecimento no banco.

    const { error } = await supabaseClient
        .from("abastecimentos")
        .insert(fuelRecord);


    fuelButton.disabled = false;

    fuelButton.textContent = "Salvar abastecimento";


    if (error) {

        console.error(error);

        showMessage(
            "fuelMessage",
            "Erro ao salvar abastecimento: " + error.message,
            "error"
        );

        return;
    }


    showMessage(
        "fuelMessage",
        "Abastecimento registrado! Total: " + formatMoney(total),
        "success"
    );


    // Limpa os campos após salvar, mantendo a data selecionada.

    fuelForm.reset();

    document.getElementById("fuelDate").value = date;


    // Atualiza o histórico.

    await loadHistory();

});


/* =========================================
7. HISTÓRICO DE QUILOMETRAGEM
========================================= */

async function loadDailyHistory() {

    const history = document.getElementById("dailyHistory");

    const { data, error } = await supabaseClient
        .from("registros_diarios")
        .select("*")
        .order("data_registro", {
            ascending: false
        });


    if (error) {

        console.error(error);

        history.textContent = "Erro ao carregar histórico.";

        return;
    }


    if (!data || data.length === 0) {

        history.textContent = "Nenhum registro encontrado.";

        return;
    }


    // Monta a lista de registros.

    history.innerHTML = data.map(function(record) {

        const kmExit = record.km_saida !== null
            ? record.km_saida + " km"
            : "Não registrado";

        const kmArrival = record.km_chegada !== null
            ? record.km_chegada + " km"
            : "Não registrado";

        const distance = record.distancia_percorrida !== null
            ? record.distancia_percorrida + " km"
            : "Aguardando os dois registros";


        return `

            <div class="history-item">

                <h3>${formatDate(record.data_registro)}</h3>

                <p>
                    <strong>Saída:</strong> ${kmExit}
                </p>

                <p>
                    <strong>Chegada:</strong> ${kmArrival}
                </p>

                <p>
                    <strong>Distância percorrida:</strong> ${distance}
                </p>

            </div>

        `;

    }).join("");

}


/* =========================================
8. HISTÓRICO DE ABASTECIMENTOS
========================================= */

async function loadFuelHistory() {

    const history = document.getElementById("fuelHistory");

    const { data, error } = await supabaseClient
        .from("abastecimentos")
        .select("*")
        .order("data_abastecimento", {
            ascending: false
        });


    if (error) {

        console.error(error);

        history.textContent = "Erro ao carregar abastecimentos.";

        return;
    }


    if (!data || data.length === 0) {

        history.textContent = "Nenhum abastecimento registrado.";

        return;
    }


    // Monta a lista de abastecimentos.

    history.innerHTML = data.map(function(record) {

        return `

            <div class="history-item">

                <h3>${formatDate(record.data_abastecimento)}</h3>

                <p>
                    <strong>Quilometragem:</strong>
                    ${record.km_abastecimento} km
                </p>

                <p>
                    <strong>Combustível:</strong>
                    ${record.combustivel}
                </p>

                <p>
                    <strong>Litros:</strong>
                    ${record.litros}
                </p>

                <p>
                    <strong>Preço por litro:</strong>
                    ${formatMoney(record.preco_litro)}
                </p>

                <p>
                    <strong>Valor total:</strong>
                    ${formatMoney(record.valor_total)}
                </p>

                <p>
                    <strong>Tanque completo:</strong>
                    ${record.tanque_completo ? "Sim" : "Não"}
                </p>

                <p>
                    <strong>Posto:</strong>
                    ${record.posto || "Não informado"}
                </p>

                <p>
                    <strong>Observações:</strong>
                    ${record.observacoes || "Nenhuma"}
                </p>

            </div>

        `;

    }).join("");

}


/* =========================================
9. CARREGAMENTO GERAL DO HISTÓRICO
========================================= */

async function loadHistory() {

    await loadDailyHistory();

    await loadFuelHistory();

}