package de.stundenzettel.account;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/account")
class AccountController {

	private final AccountService accounts;
	private final SecurityContextRepository contexts;

	AccountController(AccountService accounts, SecurityContextRepository contexts) {
		this.accounts = accounts;
		this.contexts = contexts;
	}

	record Credentials(String email, String password) {
	}

	record Reset(String email, String code, String password) {
	}

	record PasswordChange(String oldPassword, String password) {
	}

	record RecoveryCode(String recoveryCode) {
	}

	record CurrentAccount(String email) {
	}

	@GetMapping
	CurrentAccount current(@AuthenticationPrincipal Long accountId) {
		return new CurrentAccount(accounts.email(accountId));
	}

	@PostMapping("/register")
	RecoveryCode register(@RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
		AccountService.NewCode created = accounts.register(input.email(), input.password());
		signIn(created.accountId(), request, response);
		return new RecoveryCode(created.recoveryCode());
	}

	@PostMapping("/login")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void login(@RequestBody Credentials input, HttpServletRequest request, HttpServletResponse response) {
		signIn(accounts.login(input.email(), input.password()), request, response);
	}

	@PostMapping("/reset")
	RecoveryCode reset(@RequestBody Reset input, HttpServletRequest request, HttpServletResponse response) {
		AccountService.NewCode changed = accounts.reset(input.email(), input.code(), input.password());
		signIn(changed.accountId(), request, response);
		return new RecoveryCode(changed.recoveryCode());
	}

	@PostMapping("/password")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void changePassword(@AuthenticationPrincipal Long accountId, @RequestBody PasswordChange input) {
		accounts.changePassword(accountId, input.oldPassword(), input.password());
	}

	private void signIn(long accountId, HttpServletRequest request, HttpServletResponse response) {
		if (request.getSession(false) != null) {
			request.changeSessionId();
		}
		SecurityContext context = SecurityContextHolder.createEmptyContext();
		context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(accountId, null, List.of()));
		SecurityContextHolder.setContext(context);
		contexts.saveContext(context, request, response);
	}
}
