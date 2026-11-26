// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;

/// @title InkDrop v2: non-custodial USDC payment links on Ink Chain
/// @notice Each payment moves USDC straight from the payer to the seller, with a fixed 1% fee
///         to feeRecipient. The contract never holds funds and has no owner or admin functions.
contract InkDrop {
    /// Circle's native USDC on Ink Chain. The only token this contract accepts.
    address public constant USDC = 0x2D270e6886d130D724215A266106e6832161EAEd;
    uint256 public constant FEE_BPS = 100; // 1%, fixed forever
    address public immutable feeRecipient;

    /// linkIdHash is indexed so a link's payments can be filtered; linkId is kept readable.
    event Payment(
        bytes32 indexed linkIdHash,
        address indexed buyer,
        address indexed seller,
        string linkId,
        uint256 amount,
        uint256 fee
    );

    error ZeroAddress();
    error UnsupportedToken();
    error InvalidSeller();
    error ZeroAmount();
    error TransferFailed();

    constructor(address _feeRecipient) {
        if (_feeRecipient == address(0)) revert ZeroAddress();
        feeRecipient = _feeRecipient;
    }

    /// @dev Same signature as v1, so existing front ends keep working. _token must be USDC.
    function pay(address _token, address _seller, uint256 _amount, string calldata _linkId) external {
        if (_token != USDC) revert UnsupportedToken();
        if (_seller == address(0) || _seller == address(this)) revert InvalidSeller();
        if (_amount == 0) revert ZeroAmount();

        uint256 fee = (_amount * FEE_BPS) / 10_000;
        _pull(msg.sender, _seller, _amount - fee);
        if (fee > 0) _pull(msg.sender, feeRecipient, fee);

        emit Payment(keccak256(bytes(_linkId)), msg.sender, _seller, _linkId, _amount, fee);
    }

    /// @dev transferFrom that reverts on failure, whether the token reverts or returns false.
    function _pull(address from, address to, uint256 value) private {
        (bool ok, bytes memory data) = USDC.call(abi.encodeWithSelector(0x23b872dd, from, to, value));
        if (!ok || (data.length != 0 && !abi.decode(data, (bool)))) revert TransferFailed();
    }
}
