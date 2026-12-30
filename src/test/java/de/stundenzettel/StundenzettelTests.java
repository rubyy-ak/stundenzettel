package de.stundenzettel;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class StundenzettelTests {

	private static final String LOGIN = "{\"email\":\"%s\",\"password\":\"%s\"}";
	private static final String PDF = """
			{"month":"2026-12","company":{"name":"Muster & Söhne","address":"Weg 1\\nBerlin","logo":"","signature":true},
			"sheets":[{"employeeId":"%s","name":"Ayşe Łukasz <b>","number":"","place":"Büro","weeklyHours":"40:00","work":"8:00","credit":"0:00",
			"rows":[{"weekday":"Di","day":"01.12.","start":"08:00","end":"16:30","pause":"30","work":"8:00","credit":"","place":"Büro","remark":"","grey":false}]}]}""";

	@Autowired
	private MockMvc mockMvc;
	@Autowired
	private JdbcClient jdbc;

	@BeforeEach
	void emptyDatabase() {
		jdbc.sql("delete from account").update();
	}

	@Test
	void rejectsWithoutLogin() throws Exception {
		mockMvc.perform(get("/api/data")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/api/pdf")).andExpect(status().isUnauthorized());
		mockMvc.perform(get("/index.html")).andExpect(status().isOk());
	}

	@Test
	void rejectsRequestsWithoutCsrfToken() throws Exception {
		mockMvc.perform(post("/api/account/login").contentType(MediaType.APPLICATION_JSON).content(LOGIN.formatted("a@example.com", "x")))
				.andExpect(status().isForbidden());
	}

	@Test
	void keepsAccountsApart() throws Exception {
		MockHttpSession anna = register("anna@example.com");
		MockHttpSession ben = register("ben@example.com");
		send(put("/api/data"), anna, "{\"personen\":[\"Jürgen\"]}").andExpect(status().isNoContent());
		send(post("/api/pdf"), anna, PDF.formatted("a1")).andExpect(status().isNoContent());

		mockMvc.perform(get("/api/data").session(anna)).andExpect(content().json("{\"personen\":[\"Jürgen\"]}"));
		mockMvc.perform(get("/api/data").session(ben)).andExpect(jsonPath("$.personen.length()").value(0));
		mockMvc.perform(get("/api/pdf").session(ben)).andExpect(jsonPath("$.length()").value(0));

		String list = mockMvc.perform(get("/api/pdf").session(anna)).andExpect(jsonPath("$[0].month").value("2026-12"))
				.andReturn().getResponse().getContentAsString();
		int id = JsonPath.read(list, "$[0].id");
		send(post("/api/pdf/" + id + "/open"), ben, "").andExpect(status().isNotFound());
		send(post("/api/pdf/" + id + "/open"), anna, "").andExpect(status().isNoContent());
		send(delete("/api/pdf/employees/a1"), ben, "").andExpect(status().isNoContent());
		mockMvc.perform(get("/api/pdf").session(anna)).andExpect(jsonPath("$.length()").value(1));
	}

	@Test
	void replacesPdfOfSameMonth() throws Exception {
		MockHttpSession session = register("anna@example.com");
		send(post("/api/pdf"), session, PDF.formatted("a1"));
		send(post("/api/pdf"), session, PDF.formatted("a1"));
		send(post("/api/pdf"), session, PDF.formatted("a2"));
		mockMvc.perform(get("/api/pdf").session(session)).andExpect(jsonPath("$.length()").value(2));
	}

	@Test
	void checksLogin() throws Exception {
		register("anna@example.com");
		login("ANNA@example.com ", "geheim-geheim").andExpect(status().isNoContent());
		login("anna@example.com", "falsch-falsch").andExpect(status().isForbidden())
				.andExpect(jsonPath("$.detail").value("E-Mail-Adresse oder Passwort ist falsch."));
		login("wer@example.com", "geheim-geheim").andExpect(status().isForbidden());
		send(post("/api/account/register"), null, LOGIN.formatted("anna@example.com", "geheim-geheim")).andExpect(status().isConflict());
		send(post("/api/account/register"), null, LOGIN.formatted("neu@example.com", "kurz")).andExpect(status().isBadRequest());
		assertThat(jdbc.sql("select password_hash from account").query(String.class).single()).startsWith("$2");
	}

	@Test
	void recoveryCodeWorksOnce() throws Exception {
		String body = send(post("/api/account/register"), null, LOGIN.formatted("anna@example.com", "geheim-geheim")).andReturn().getResponse().getContentAsString();
		String reset = "{\"email\":\"anna@example.com\",\"code\":\"%s\",\"password\":\"neues-passwort\"}"
				.formatted(JsonPath.<String>read(body, "$.recoveryCode").toLowerCase());
		send(post("/api/account/reset"), null, reset).andExpect(status().isOk());
		send(post("/api/account/reset"), null, reset).andExpect(status().isForbidden());
		login("anna@example.com", "geheim-geheim").andExpect(status().isForbidden());
		login("anna@example.com", "neues-passwort").andExpect(status().isNoContent());
	}

	@Test
	void logoutEndsSession() throws Exception {
		MockHttpSession session = register("anna@example.com");
		send(post("/api/account/logout"), session, "").andExpect(status().isNoContent());
		assertThat(session.isInvalid()).isTrue();
	}

	private MockHttpSession register(String email) throws Exception {
		return (MockHttpSession) send(post("/api/account/register"), null, LOGIN.formatted(email, "geheim-geheim"))
				.andExpect(status().isOk()).andReturn().getRequest().getSession(false);
	}

	private ResultActions login(String email, String password) throws Exception {
		return send(post("/api/account/login"), null, LOGIN.formatted(email, password));
	}

	private ResultActions send(MockHttpServletRequestBuilder request, MockHttpSession session, String body) throws Exception {
		if (session != null) {
			request.session(session);
		}
		return mockMvc.perform(request.with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body));
	}
}
